import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, EventEmitter, HostBinding, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { catchError, concatMap, debounceTime, EMPTY, finalize, forkJoin, groupBy, interval, map, mergeMap, Observable, of, Subject, Subscription, switchMap, tap } from 'rxjs';
import { BulkAction, ChecklistItem, NameCount, Note, NoteFilter, NotePage, NotePatch, NoteStats, NoteView, REPEAT_OPTIONS } from '../model/note';
import { EXCERPT_LENGTH } from '../note-text/excerpt.pipe';
import { NoteService } from '../service/note.service';

@Component({
  selector: 'app-list-note',
  templateUrl: './list-note.component.html',
  styleUrls: ['./list-note.component.css', './note-card.css'],
  // Gõ trong form không phải tính lại cả danh sách
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ListNoteComponent implements OnInit, OnDestroy {
  private static readonly MAX_TAGS = 12;

  /** Ghi chú đang mở trong form: khóa thao tác để form không ghi đè lên thay đổi ở đây. */
  @Input() editingId: number | null = null;
  @Output() edit = new EventEmitter<Note>();
  @Output() statsChange = new EventEmitter<NoteStats>();
  /** Những ghi chú vừa hoàn thành, lưu trữ hoặc xóa nên không cần nhắc nữa. */
  @Output() closed = new EventEmitter<Note[]>();

  filter: NoteFilter = this.emptyFilter('ACTIVE');
  stats?: NoteStats;
  page?: NotePage;
  pageIndex = 0;
  groups: { key: string, title: string, notes: Note[] }[] = [];
  loadFailed = false;
  /** Đang chờ dữ liệu mới, những gì đang hiện có thể đã cũ. */
  @HostBinding('class.loading') @HostBinding('attr.aria-busy') loading = true;
  /** Những ghi chú vừa xóa, còn hoàn tác được. */
  undoNotes: Note[] = [];
  /** Từ khóa của kết quả đang hiện, để tô sáng. */
  keyword = '';
  /** Những ghi chú được đánh dấu trên trang đang hiện. */
  selected = new Set<number>();
  /** Những ghi chú dài đang hiện toàn bộ nội dung. */
  expanded = new Set<number>();
  readonly excerptLength = EXCERPT_LENGTH;
  bulkTags = '';
  typeOptions: NameCount[] = [];
  tagOptions: NameCount[] = [];
  showAllTags = false;
  now = Date.now();
  /** Ghi chú có thao tác chưa xong: khóa nút cho tới khi có dữ liệu mới. */
  busyIds = new Set<number>();

  /** Thao tác trên cùng ghi chú chạy lần lượt để kết quả đúng theo thứ tự người dùng bấm. */
  private actions$ = new Subject<{ key: number, action: Observable<unknown> }>();
  private undoTimer = 0;
  /** Nút vừa bấm trên thẻ ghi chú, để trả lại vị trí bàn phím sau khi tải lại. */
  private lastAction?: { noteId: string, note: number, button: number };
  private pending = 0;
  private load$ = new Subject<void>();
  private keyword$ = new Subject<void>();
  private subscriptions = new Subscription();

  constructor(private noteService: NoteService, private toastr: ToastrService,
              private changeDetector: ChangeDetectorRef, private element: ElementRef<HTMLElement>) {
  }

  ngOnInit(): void {
    this.subscriptions.add(this.load$.pipe(
      map(() => this.filter.keyword.trim()),
      switchMap(keyword => forkJoin({
        page: this.noteService.search(this.filter, this.pageIndex),
        stats: this.noteService.stats(),
        // stats đã có sẵn các loại của mục ACTIVE
        types: this.filter.view === 'ACTIVE' ? of(null) : this.noteService.types(this.filter.view)
      }).pipe(map(result => ({...result, keyword})), catchError(error => {
        this.loadFailed = true;
        this.loading = false;
        this.changeDetector.markForCheck();
        if (!this.pending) {
          this.busyIds.clear();
        }
        return this.showError(error);
      })))
    ).subscribe(({page, stats, types, keyword}) => this.show(page, stats, types ?? stats.types, keyword)));
    this.subscriptions.add(this.actions$.pipe(
      groupBy(item => item.key),
      mergeMap(group => group.pipe(concatMap(item => item.action)))
    ).subscribe());
    this.subscriptions.add(interval(30000).subscribe(() => this.checkOverdue()));
    this.subscriptions.add(this.keyword$.pipe(debounceTime(300)).subscribe(() => this.applyFilter()));
    this.reload();
  }

  ngOnDestroy(): void {
    clearTimeout(this.undoTimer);
    this.subscriptions.unsubscribe();
  }

  get canDrag(): boolean {
    return this.filter.sort === 'MANUAL' && this.filter.view !== 'TRASH';
  }

  get filtering(): boolean {
    const {keyword, type, tag, due, completed} = this.filter;
    return !!(keyword.trim() || type || tag || due || completed);
  }

  /** Bỏ qua ghi chú đang mở trong form. */
  get selectedNotes(): Note[] {
    return this.page?.content.filter(note => this.selected.has(note.id) && note.id !== this.editingId) || [];
  }

  get allSelected(): boolean {
    return !!this.page?.content.every(note => this.selected.has(note.id) || note.id === this.editingId);
  }

  /** Các nhãn dùng nhiều nhất, cùng nhãn đang lọc. */
  get visibleTags(): NameCount[] {
    return this.showAllTags ? this.tagOptions : this.tagOptions.filter((tag, index) =>
      index < ListNoteComponent.MAX_TAGS || tag.name === this.filter.tag);
  }

  get canExpandTags(): boolean {
    return this.tagOptions.length > ListNoteComponent.MAX_TAGS;
  }

  /** Giữ phím Enter chỉ tính là bấm một lần. */
  ignoreRepeat(event: KeyboardEvent) {
    if (event.repeat) {
      event.preventDefault();
    }
  }

  isBusy(notes: Note[]): boolean {
    return notes.some(note => this.busyIds.has(note.id));
  }

  toggleSelected(note: Note) {
    if (!this.selected.delete(note.id)) {
      this.selected.add(note.id);
    }
  }

  toggleExpanded(note: Note) {
    if (!this.expanded.delete(note.id)) {
      this.expanded.add(note.id);
    }
  }

  toggleAll() {
    this.selected = this.allSelected ? new Set() : new Set(this.page?.content.map(note => note.id));
  }

  reload() {
    this.loading = true;
    this.changeDetector.markForCheck();
    this.load$.next();
  }

  onSaved(saved: Note) {
    const note = this.page?.content.find(item => item.id === saved.id);
    if (note) {
      Object.assign(note, saved);
      this.changeDetector.markForCheck();
    }
    this.reload();
  }

  applyFilter() {
    this.goTo(0);
  }

  onKeyword() {
    this.keyword$.next();
  }

  setView(view: NoteView) {
    this.filter = this.emptyFilter(view);
    this.applyFilter();
  }

  clearFilter() {
    this.filter = {...this.emptyFilter(this.filter.view), sort: this.filter.sort};
    this.applyFilter();
  }

  filterTag(tag: string) {
    this.filter.tag = this.filter.tag === tag ? '' : tag;
    this.applyFilter();
  }

  goTo(pageIndex: number) {
    this.pageIndex = pageIndex;
    this.selected.clear();
    this.expanded.clear();
    this.changeDetector.markForCheck();
    this.reload();
  }

  drop(event: CdkDragDrop<Note[]>, notes: Note[]) {
    if (event.previousIndex === event.currentIndex) {
      return;
    }
    moveItemInArray(notes, event.previousIndex, event.currentIndex);
    this.run(this.noteService.reorder(notes.map(note => note.id)));
  }

  patch(note: Note, patch: NotePatch, message?: string) {
    this.run(this.noteService.patch(note.id, patch).pipe(tap(saved => {
      if (saved.completed || saved.archived) {
        this.closed.emit([saved]);
      }
    })), message, note);
  }

  togglePinned(note: Note) {
    this.patch(note, {pinned: !note.pinned}, note.archived ? 'Đã ghim và đưa ra khỏi lưu trữ' : undefined);
  }

  toggleCompleted(note: Note) {
    this.patch(note, {completed: !note.completed},
      note.repeatRule && !note.completed ? 'Đã hoàn thành và tạo lần kế tiếp' : undefined);
  }

  toggleItem(note: Note, item: ChecklistItem) {
    item.done = !item.done;
    this.run(this.noteService.setItemDone(note.id, item.id!, item.done), undefined, note);
  }

  moveToTrash(note: Note) {
    this.run(this.noteService.moveToTrash(note.id).pipe(tap(() => {
      this.offerUndo([note]);
      this.closed.emit([note]);
    })), undefined, note);
  }

  undo() {
    if (this.undoNotes.length === 1) {
      this.restore(this.undoNotes[0]);
    } else {
      this.bulk('RESTORE', this.undoNotes);
    }
  }

  restore(note: Note) {
    this.closeUndo();
    this.run(this.noteService.restore(note.id), note.archived ? 'Đã khôi phục vào Lưu trữ' : 'Đã khôi phục ghi chú', note);
  }

  deleteForever(note: Note) {
    if (confirm('Xóa vĩnh viễn ghi chú này?')) {
      this.closeUndo();
      this.run(this.noteService.deleteForever(note.id), 'Đã xóa vĩnh viễn', note);
    }
  }

  emptyTrash() {
    if (confirm(`Xóa vĩnh viễn ${this.stats?.trash} ghi chú trong thùng rác?`)) {
      this.closeUndo();
      this.run(this.noteService.emptyTrash(), 'Đã dọn thùng rác');
    }
  }

  bulk(action: BulkAction, notes: Note[]) {
    if (!notes.length || (action === 'DELETE' && !confirm(`Xóa vĩnh viễn ${notes.length} ghi chú đã chọn?`))) {
      return;
    }
    const tags = action === 'ADD_TAGS' ? this.bulkTags.split(',').map(tag => tag.trim()).filter(Boolean) : undefined;
    if (tags && !tags.length) {
      this.toastr.warning('Hãy nhập nhãn cần gắn');
      return;
    }
    this.closeUndo();
    const label = {
      ARCHIVE: 'Đã lưu trữ', UNARCHIVE: 'Đã bỏ lưu trữ', TRASH: '', RESTORE: 'Đã khôi phục',
      DELETE: 'Đã xóa vĩnh viễn', ADD_TAGS: 'Đã gắn nhãn cho'
    }[action];
    const request = this.noteService.bulk(notes.map(note => note.id), action, tags).pipe(tap(({updated}) => {
      this.selected.clear();
      this.bulkTags = '';
      if (action === 'ARCHIVE' || action === 'TRASH') {
        this.closed.emit(notes);
      }
      if (action === 'TRASH') {
        this.offerUndo(notes);
      } else {
        this.toastr.success(`${label} ${updated} ghi chú`);
      }
    }));
    this.run(request, undefined, undefined, notes);
  }

  isOverdue(note: Note): boolean {
    return !!note.endDate && !note.completed && new Date(note.endDate).getTime() < this.now;
  }

  repeatLabel(note: Note): string | undefined {
    return REPEAT_OPTIONS.find(option => option.value === note.repeatRule)?.name;
  }

  doneCount(note: Note): number {
    return note.checklist.filter(item => item.done).length;
  }

  trackByKey(_: number, group: { key: string }) {
    return group.key;
  }

  trackById(_: number, item: { id?: number }) {
    return item.id;
  }

  /** Giữ nguyên thẻ option khi tải lại, nếu không ô chọn sẽ mất giá trị đang chọn. */
  trackByName(_: number, item: NameCount) {
    return item.name;
  }

  /** Có ghi chú vừa quá hạn trong lúc trang đang mở: tải lại để nhãn và số liệu cùng đổi. */
  private checkOverdue() {
    const before = this.now;
    this.now = Date.now();
    if (this.page?.content.some(note => this.isOverdue(note) && new Date(note.endDate!).getTime() >= before)) {
      this.changeDetector.markForCheck();
      this.reload();
    }
  }

  private offerUndo(notes: Note[]) {
    this.closeUndo();
    this.undoNotes = notes;
    this.undoTimer = window.setTimeout(() => {
      this.undoNotes = [];
      this.changeDetector.markForCheck();
    }, 7000);
  }

  private closeUndo() {
    clearTimeout(this.undoTimer);
    this.undoNotes = [];
  }

  private show(page: NotePage, stats: NoteStats, types: NameCount[], keyword: string) {
    // Dữ liệu này có thể đã cũ; thao tác cuối cùng xong sẽ tải lại
    if (this.pending) {
      return;
    }
    // Trang cuối vừa hết ghi chú thì lùi về trang còn dữ liệu
    if (!page.content.length && page.totalPages > 0) {
      this.goTo(page.totalPages - 1);
      return;
    }
    this.loadFailed = false;
    this.loading = false;
    this.now = Date.now();
    this.page = page;
    this.keyword = keyword;
    // Ghi chú đã rời khỏi trang thì không còn được chọn
    this.selected = new Set(page.content.map(note => note.id).filter(id => this.selected.has(id)));
    this.stats = stats;
    this.busyIds.clear();
    this.typeOptions = this.withSelected(types, this.filter.type);
    this.tagOptions = this.withSelected(stats.tags, this.filter.tag);
    const pinned = page.content.filter(note => note.pinned);
    const others = page.content.filter(note => !note.pinned);
    this.groups = [
      {key: 'pinned', title: 'Đã ghim', notes: pinned},
      {key: 'others', title: pinned.length ? 'Khác' : '', notes: others}
    ].filter(group => group.notes.length);
    this.changeDetector.markForCheck();
    this.restoreFocus();
    this.statsChange.emit(stats);
  }

  private articles(): HTMLElement[] {
    return Array.from(this.element.nativeElement.querySelectorAll('article'));
  }

  /** Nút bị khóa trong lúc chờ nên trình duyệt bỏ chọn nó; ghi lại để chọn lại sau. */
  private rememberFocus() {
    // Bấm bằng chuột thì không, kẻo nhấn phím cách để cuộn trang lại thành bấm nút
    const button = document.querySelector(':focus-visible');
    const article = button?.closest<HTMLElement>('article');
    const buttons = article?.querySelectorAll('.actions button');
    const index = buttons ? Array.from(buttons).indexOf(button!) : -1;
    this.lastAction = article && index >= 0
      ? {noteId: article.dataset['id']!, note: this.articles().indexOf(article), button: index}
      : undefined;
  }

  /**
   * Chọn lại nút vừa bấm. Ghi chú đã rời danh sách thì chọn ô đánh dấu của ghi chú thế chỗ nó,
   * không chọn nút để bấm lần nữa không xóa nhầm.
   */
  private restoreFocus() {
    const last = this.lastAction;
    this.lastAction = undefined;
    if (!last || document.activeElement !== document.body) {
      return;
    }
    this.changeDetector.detectChanges();
    const articles = this.articles();
    const article = articles.find(item => item.dataset['id'] === last.noteId);
    const target = article
      ? article.querySelectorAll<HTMLElement>('.actions button')[last.button]
      : articles[Math.min(last.note, articles.length - 1)]?.querySelector<HTMLElement>('.select');
    target?.focus({preventScroll: true});
  }

  /** Thực hiện thao tác rồi tải lại, kể cả khi lỗi, để màn hình khớp với dữ liệu thật. */
  private run(action: Observable<unknown>, message?: string, note?: Note, busy = note ? [note] : []) {
    this.pending++;
    this.rememberFocus();
    busy.forEach(item => this.busyIds.add(item.id));
    this.actions$.next({key: note?.id ?? 0, action: action.pipe(
      tap(result => {
        if (message) {
          this.toastr.success(message);
        }
        // Không còn thao tác nào khác đang chờ: cập nhật ngay, phòng khi lần tải lại bị lỗi
        if (note && result && this.pending === 1) {
          Object.assign(note, result);
        }
      }),
      catchError(error => this.showError(error)),
      finalize(() => {
        this.changeDetector.markForCheck();
        if (--this.pending === 0) {
          this.reload();
        }
      })
    )});
  }

  /** Giữ mục đang lọc trong danh sách chọn dù không còn ghi chú nào thuộc mục đó. */
  private withSelected(options: NameCount[], selected: string): NameCount[] {
    return !selected || options.some(option => option.name === selected)
      ? options
      : [...options, {name: selected, count: 0}];
  }

  private showError(error: HttpErrorResponse) {
    this.toastr.error(this.noteService.errorMessage(error));
    return EMPTY;
  }

  private emptyFilter(view: NoteView): NoteFilter {
    return {view, keyword: '', type: '', tag: '', due: '', completed: '', sort: 'MANUAL'};
  }
}

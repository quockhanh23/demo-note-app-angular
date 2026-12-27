import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { catchError, concatMap, debounceTime, EMPTY, finalize, forkJoin, groupBy, mergeMap, Observable, of, Subject, Subscription, switchMap, tap } from 'rxjs';
import { ChecklistItem, NameCount, Note, NoteFilter, NotePage, NotePatch, NoteStats, NoteView, REPEAT_OPTIONS } from '../model/note';
import { NoteService } from '../service/note.service';

@Component({
  selector: 'app-list-note',
  templateUrl: './list-note.component.html',
  styleUrls: ['./list-note.component.css'],
  // Gõ trong form không phải tính lại cả danh sách
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ListNoteComponent implements OnInit, OnDestroy {
  /** Ghi chú đang mở trong form: khóa thao tác để form không ghi đè lên thay đổi ở đây. */
  @Input() editingId: number | null = null;
  @Output() edit = new EventEmitter<Note>();
  @Output() statsChange = new EventEmitter<NoteStats>();

  filter: NoteFilter = this.emptyFilter('ACTIVE');
  stats?: NoteStats;
  page?: NotePage;
  pageIndex = 0;
  groups: { key: string, title: string, notes: Note[] }[] = [];
  loadFailed = false;
  /** Ghi chú vừa xóa, còn hoàn tác được. */
  undoNote: Note | null = null;
  typeOptions: NameCount[] = [];
  tagOptions: NameCount[] = [];
  now = Date.now();
  /** Ghi chú có thao tác chưa xong: khóa nút cho tới khi có dữ liệu mới. */
  busyIds = new Set<number>();

  /** Thao tác trên cùng ghi chú chạy lần lượt để kết quả đúng theo thứ tự người dùng bấm. */
  private actions$ = new Subject<{ key: number, action: Observable<unknown> }>();
  private undoTimer = 0;
  private pending = 0;
  private load$ = new Subject<void>();
  private keyword$ = new Subject<void>();
  private subscriptions = new Subscription();

  constructor(private noteService: NoteService, private toastr: ToastrService,
              private changeDetector: ChangeDetectorRef) {
  }

  ngOnInit(): void {
    this.subscriptions.add(this.load$.pipe(
      switchMap(() => forkJoin({
        page: this.noteService.search(this.filter, this.pageIndex),
        stats: this.noteService.stats(),
        // stats đã có sẵn các loại của mục ACTIVE
        types: this.filter.view === 'ACTIVE' ? of(null) : this.noteService.types(this.filter.view)
      }).pipe(catchError(error => {
        this.loadFailed = true;
        this.changeDetector.markForCheck();
        if (!this.pending) {
          this.busyIds.clear();
        }
        return this.showError(error);
      })))
    ).subscribe(({page, stats, types}) => this.show(page, stats, types ?? stats.types)));
    this.subscriptions.add(this.actions$.pipe(
      groupBy(item => item.key),
      mergeMap(group => group.pipe(concatMap(item => item.action)))
    ).subscribe());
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

  reload() {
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
    this.pageIndex = 0;
    this.reload();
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
    this.run(this.noteService.patch(note.id, patch), message, note);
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
    this.run(this.noteService.moveToTrash(note.id).pipe(tap(() => this.offerUndo(note))), undefined, note);
  }

  undo() {
    if (this.undoNote) {
      this.restore(this.undoNote);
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

  private offerUndo(note: Note) {
    this.closeUndo();
    this.undoNote = note;
    this.undoTimer = window.setTimeout(() => {
      this.undoNote = null;
      this.changeDetector.markForCheck();
    }, 7000);
  }

  private closeUndo() {
    clearTimeout(this.undoTimer);
    this.undoNote = null;
  }

  private show(page: NotePage, stats: NoteStats, types: NameCount[]) {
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
    this.now = Date.now();
    this.page = page;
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
    this.statsChange.emit(stats);
  }

  /** Thực hiện thao tác rồi tải lại, kể cả khi lỗi, để màn hình khớp với dữ liệu thật. */
  private run(action: Observable<unknown>, message?: string, note?: Note) {
    this.pending++;
    if (note) {
      this.busyIds.add(note.id);
    }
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

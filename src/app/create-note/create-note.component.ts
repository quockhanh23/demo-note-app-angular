import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, ElementRef, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { NameCount, Note, NOTE_COLORS, NoteRequest, REMIND_OPTIONS, REPEAT_OPTIONS } from '../model/note';
import { NoteService } from '../service/note.service';
import { ReminderService } from '../service/reminder.service';

@Component({
  selector: 'app-create-note',
  templateUrl: './create-note.component.html',
  styleUrls: ['./create-note.component.css']
})
export class CreateNoteComponent {
  @Input() types: NameCount[] = [];
  @Output() saved = new EventEmitter<Note>();

  readonly colors = NOTE_COLORS;
  readonly remindOptions = REMIND_OPTIONS;
  readonly repeatOptions = REPEAT_OPTIONS;
  opened = false;
  saving = false;
  editingId: number | null = null;
  note = this.emptyNote();
  tagText = '';
  /** Giá trị của ô datetime-local, theo giờ máy người dùng. */
  endDate = '';
  newItem = '';
  preview = false;
  private original = '';
  /** Nút đã mở form, để trả lại vị trí bàn phím khi đóng. */
  private opener: HTMLElement | null = null;
  /** Phần tử đang chọn lúc bấm lưu, để trả lại nếu lưu lỗi. */
  private submitter: HTMLElement | null = null;
  /** Vị trí cuộn trước khi mở form, dùng khi form nằm ở đầu trang. */
  private returnTo: number | null = null;
  /** Bản của ghi chú lúc mở form, để biết nơi khác đã sửa hay chưa. */
  private revision: number | null = null;

  constructor(private noteService: NoteService, private toastr: ToastrService,
              private element: ElementRef<HTMLElement>, private reminderService: ReminderService,
              private changeDetector: ChangeDetectorRef) {
  }

  showCreateForm() {
    this.open(null, this.emptyNote());
  }

  /** Hỏi trước khi tải lại hoặc đóng trang lúc còn nội dung chưa lưu. */
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent) {
    if (this.opened && this.isDirty()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  /** Tạo ghi chú có hạn lúc 9 giờ sáng của ngày được chọn. */
  createOn(day: Date) {
    if (this.canReplace()) {
      const endDate = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9).toISOString();
      this.open(null, {...this.emptyNote(), endDate});
    }
  }

  edit(note: Note) {
    if (!this.canReplace()) {
      return;
    }
    const {name, content, type, color, endDate, remindBefore, repeatRule, pinned, tags, checklist} = note;
    this.revision = note.revision;
    this.open(note.id, {
      name, content, type, color, endDate, remindBefore, repeatRule, pinned, tags,
      checklist: checklist.map(item => ({...item}))
    });
  }

  closeCreateForm() {
    if (this.confirmDiscard()) {
      this.close();
    }
  }

  onEscape(event: KeyboardEvent) {
    // Đang gõ dở bằng bộ gõ thì Esc là để hủy chữ đang gõ
    if (!event.isComposing && !this.saving) {
      this.closeCreateForm();
    }
  }

  addItem() {
    const content = this.newItem.trim();
    if (content) {
      this.note.checklist.push({content, done: false});
      this.newItem = '';
    }
  }

  removeItem(index: number) {
    this.note.checklist.splice(index, 1);
  }

  /** incompleteDate: ô hạn chót mới nhập dở, trình duyệt trả về giá trị rỗng. */
  save(incompleteDate = false) {
    if (this.saving) {
      return;
    }
    if (incompleteDate || (this.endDate && new Date(this.endDate).getFullYear() < 2000)) {
      this.toastr.warning('Hạn chót chưa hợp lệ');
      return;
    }
    this.addItem();
    const request = this.buildRequest();
    if (!request.name?.trim() && !request.content?.trim() && !request.checklist.length) {
      this.toastr.warning('Hãy nhập tiêu đề, nội dung hoặc đầu việc');
      return;
    }
    if (request.remindBefore !== null) {
      this.reminderService.requestPermission();
    }
    this.submitter = document.activeElement as HTMLElement | null;
    this.send(request, this.revision);
  }

  /** Đã sang chế độ xem khác nên vị trí cuộn cũ không còn đúng. */
  forgetScroll() {
    this.returnTo = null;
  }

  /** Các ô bị khóa trong lúc lưu nên trình duyệt bỏ chọn ô đang gõ. */
  private restoreFocus() {
    this.changeDetector.detectChanges();
    if (document.activeElement === document.body) {
      this.submitter?.focus({preventScroll: true});
    }
  }

  private send(request: NoteRequest, revision: number | null) {
    this.saving = true;
    const result = this.editingId === null
      ? this.noteService.create(request)
      : this.noteService.update(this.editingId, request, revision);
    result.subscribe({
      next: note => {
        this.saving = false;
        const created = this.editingId === null;
        this.toastr.success(created ? 'Đã tạo ghi chú' : 'Đã lưu ghi chú');
        if (created) {
          // Ghi chú mới nằm đầu danh sách nên ở lại đó
          this.forgetScroll();
        }
        this.close();
        this.saved.emit(note);
      },
      error: (error: HttpErrorResponse) => {
        this.saving = false;
        if (error.status === 412) {
          // Không đồng ý thì form vẫn mở, người dùng còn chép lại được phần mình viết
          if (confirm('Ghi chú vừa được thay đổi ở nơi khác. Lưu đè bằng bản của bạn?')) {
            this.send(request, null);
          } else {
            this.restoreFocus();
          }
          return;
        }
        this.toastr.error(this.noteService.errorMessage(error));
        this.restoreFocus();
      }
    });
  }

  private open(id: number | null, note: NoteRequest) {
    // Form đang mở thì nó đẩy danh sách xuống, trừ đi để ra vị trí khi đóng
    const height = this.element.nativeElement.offsetHeight;
    this.returnTo = window.matchMedia('(max-width: 991px)').matches ? Math.max(0, window.scrollY - height) : null;
    this.editingId = id;
    this.note = note;
    this.tagText = note.tags.join(', ');
    this.endDate = this.toLocalInput(note.endDate);
    this.newItem = '';
    this.preview = false;
    this.opened = true;
    this.original = this.snapshot();
    // Trên màn hình nhỏ form nằm ở đầu trang, có thể đang khuất vì đã cuộn xuống
    const element = this.element.nativeElement;
    if (!element.contains(document.activeElement)) {
      this.opener = document.activeElement as HTMLElement | null;
    }
    this.keepInPlace(this.opener);
    this.changeDetector.detectChanges();
    element.scrollIntoView({block: 'nearest'});
    // Màn hình cảm ứng thì không, vì bàn phím ảo sẽ bật lên che mất form
    if (!window.matchMedia('(pointer: coarse)').matches) {
      element.querySelector<HTMLElement>('#name')?.focus({preventScroll: true});
    }
  }

  private close() {
    this.opened = false;
    this.editingId = null;
    const {opener, returnTo} = this;
    this.opener = null;
    this.returnTo = null;
    if (returnTo === null) {
      this.keepInPlace(opener);
    }
    // Đợi vẽ lại xong, vì nút mở form đang bị ẩn hoặc khóa
    setTimeout(() => {
      if (returnTo !== null) {
        window.scrollTo(0, returnTo);
      }
      if (document.activeElement === document.body) {
        opener?.focus({preventScroll: true});
      }
    });
  }

  /** Trên màn hình rộng, danh sách co giãn khi form mở và đóng; giữ ghi chú đang sửa ở yên một chỗ. */
  private keepInPlace(element: HTMLElement | null) {
    if (!element || this.returnTo !== null) {
      return;
    }
    const top = element.getBoundingClientRect().top;
    // Chỉ khi nó đang trong tầm nhìn; người dùng có thể đã cuộn đi chỗ khác
    if (top >= 0 && top <= window.innerHeight) {
      setTimeout(() => {
        if (element.isConnected) {
          window.scrollBy(0, element.getBoundingClientRect().top - top);
        }
      });
    }
  }

  private canReplace(): boolean {
    if (this.saving) {
      this.toastr.info('Đang lưu ghi chú trước, vui lòng đợi');
      return false;
    }
    return !this.opened || this.confirmDiscard();
  }

  private confirmDiscard(): boolean {
    return !this.isDirty() || confirm('Bỏ những thay đổi chưa lưu?');
  }

  private isDirty(): boolean {
    return this.snapshot() !== this.original;
  }

  private snapshot(): string {
    return JSON.stringify([this.buildRequest(), this.newItem]);
  }

  private buildRequest(): NoteRequest {
    return {
      ...this.note,
      tags: this.tagText.split(',').map(tag => tag.trim()).filter(Boolean),
      checklist: this.note.checklist.filter(item => item.content.trim()),
      endDate: this.endDate ? new Date(this.endDate).toISOString() : null,
      // Nhắc và lặp lại chỉ có nghĩa khi có hạn chót
      remindBefore: this.endDate ? this.note.remindBefore : null,
      repeatRule: this.endDate ? this.note.repeatRule : null
    };
  }

  private toLocalInput(iso: string | null): string {
    if (!iso) {
      return '';
    }
    const date = new Date(iso);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }

  private emptyNote(): NoteRequest {
    return {
      name: '', content: '', type: '', color: null, endDate: null, remindBefore: null, repeatRule: null,
      pinned: false, tags: [], checklist: []
    };
  }
}

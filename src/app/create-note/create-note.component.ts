import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, EventEmitter, HostListener, Input, Output } from '@angular/core';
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
  /** Bản của ghi chú lúc mở form, để biết nơi khác đã sửa hay chưa. */
  private revision: number | null = null;

  constructor(private noteService: NoteService, private toastr: ToastrService,
              private element: ElementRef<HTMLElement>, private reminderService: ReminderService) {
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
    this.send(request, this.revision);
  }

  private send(request: NoteRequest, revision: number | null) {
    this.saving = true;
    const result = this.editingId === null
      ? this.noteService.create(request)
      : this.noteService.update(this.editingId, request, revision);
    result.subscribe({
      next: note => {
        this.saving = false;
        this.toastr.success(this.editingId === null ? 'Đã tạo ghi chú' : 'Đã lưu ghi chú');
        this.close();
        this.saved.emit(note);
      },
      error: (error: HttpErrorResponse) => {
        this.saving = false;
        if (error.status === 412) {
          // Không đồng ý thì form vẫn mở, người dùng còn chép lại được phần mình viết
          if (confirm('Ghi chú vừa được thay đổi ở nơi khác. Lưu đè bằng bản của bạn?')) {
            this.send(request, null);
          }
          return;
        }
        this.toastr.error(this.noteService.errorMessage(error));
      }
    });
  }

  private open(id: number | null, note: NoteRequest) {
    this.editingId = id;
    this.note = note;
    this.tagText = note.tags.join(', ');
    this.endDate = this.toLocalInput(note.endDate);
    this.newItem = '';
    this.preview = false;
    this.opened = true;
    this.original = this.snapshot();
    // Trên màn hình nhỏ form nằm ở đầu trang, có thể đang khuất vì đã cuộn xuống
    this.element.nativeElement.scrollIntoView({block: 'nearest'});
  }

  private close() {
    this.opened = false;
    this.editingId = null;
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

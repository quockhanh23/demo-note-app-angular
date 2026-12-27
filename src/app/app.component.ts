import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { Subscription } from 'rxjs';
import { CalendarNoteComponent } from './calendar-note/calendar-note.component';
import { CreateNoteComponent } from './create-note/create-note.component';
import { ViewMode } from './header/header.component';
import { ListNoteComponent } from './list-note/list-note.component';
import { Note, NoteStats, SNOOZE_OPTIONS } from './model/note';
import { NoteService } from './service/note.service';
import { ReminderService } from './service/reminder.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent implements OnInit, OnDestroy {
  @ViewChild(ListNoteComponent) list!: ListNoteComponent;
  @ViewChild(CalendarNoteComponent) calendar?: CalendarNoteComponent;
  @ViewChild(CreateNoteComponent) form!: CreateNoteComponent;

  readonly snoozeOptions = SNOOZE_OPTIONS;
  title = 'NoteApp_FE';
  mode: ViewMode = 'list';
  stats?: NoteStats;
  reminders: Note[] = [];
  private subscription = new Subscription();
  /** Vị trí cuộn của từng chế độ xem. */
  private scrollTops: Record<ViewMode, number> = {list: 0, calendar: 0};

  constructor(private noteService: NoteService, private reminderService: ReminderService,
              private toastr: ToastrService, private changeDetector: ChangeDetectorRef) {
  }

  ngOnInit(): void {
    this.subscription = this.reminderService.watch().subscribe(note => {
      this.dismissReminder(note);
      this.reminders.push(note);
    });
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }

  /** Trả lại vị trí cuộn cũ của chế độ xem, thay vì dùng chung một vị trí cho hai trang dài ngắn khác nhau. */
  setMode(mode: ViewMode) {
    if (mode === this.mode) {
      return;
    }
    this.scrollTops[this.mode] = window.scrollY;
    this.mode = mode;
    this.changeDetector.detectChanges();
    window.scrollTo(0, this.scrollTops[mode]);
  }

  onSaved(note: Note) {
    this.refreshReminder(note);
    this.list.onSaved(note);
    this.calendar?.reload();
  }

  /** Lấy bản mới nhất trước khi sửa, vì dữ liệu đang hiện có thể đã cũ. */
  editById(id: number) {
    this.noteService.get(id).subscribe({
      next: note => {
        if (note.deleted) {
          this.toastr.info('Ghi chú đang ở trong thùng rác');
        } else {
          this.form.edit(note);
        }
      },
      error: (error: HttpErrorResponse) => this.toastr.error(this.noteService.errorMessage(error))
    });
  }

  openReminder(note: Note) {
    this.dismissReminder(note);
    this.editById(note.id);
  }

  snooze(note: Note, until: Date) {
    this.dismissReminder(note);
    this.noteService.snooze(note.id, until).subscribe({
      next: () => this.toastr.success(
        `Sẽ nhắc lại lúc ${until.toLocaleString('vi-VN', {dateStyle: 'short', timeStyle: 'short'})}`),
      error: (error: HttpErrorResponse) => {
        // 4xx: ghi chú đã hoàn thành, lưu trữ hoặc xóa ở nơi khác, có thử lại cũng không được
        if (!(error.status >= 400 && error.status < 500)) {
          this.reminders.push(note);
        }
        this.toastr.error(this.noteService.errorMessage(error));
      }
    });
  }

  /** Hạn chót vừa được dời trên lịch, lời nhắc theo hạn cũ không còn đúng. */
  onMoved(note: Note) {
    this.dismissReminder(note);
    this.list.reload();
  }

  dismissReminder(note: Note) {
    this.dismissReminders([note]);
  }

  dismissReminders(notes: Note[]) {
    const ids = new Set(notes.map(note => note.id));
    this.reminders = this.reminders.filter(item => !ids.has(item.id));
  }

  /** Ghi chú vừa sửa: đổi lịch thì bỏ lời nhắc cũ, không thì chỉ cập nhật nội dung. */
  private refreshReminder(note: Note) {
    this.reminders = this.reminders
      .filter(item => item.id !== note.id
        || (item.endDate === note.endDate && item.remindBefore === note.remindBefore))
      .map(item => item.id === note.id ? note : item);
  }

  trackById(_: number, note: Note) {
    return note.id;
  }
}

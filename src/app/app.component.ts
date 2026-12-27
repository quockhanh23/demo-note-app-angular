import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { Subscription } from 'rxjs';
import { CalendarNoteComponent } from './calendar-note/calendar-note.component';
import { CreateNoteComponent } from './create-note/create-note.component';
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
  mode: 'list' | 'calendar' = 'list';
  stats?: NoteStats;
  reminders: Note[] = [];
  private subscription = new Subscription();

  constructor(private noteService: NoteService, private reminderService: ReminderService,
              private toastr: ToastrService) {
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

  onSaved(note: Note) {
    this.list.onSaved(note);
    this.calendar?.reload();
  }

  /** Lấy bản mới nhất trước khi sửa, vì lịch và lời nhắc có thể đã cũ. */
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
        this.reminders.push(note);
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
    this.reminders = this.reminders.filter(item => item.id !== note.id);
  }

  trackById(_: number, note: Note) {
    return note.id;
  }
}

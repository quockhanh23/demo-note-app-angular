import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { catchError, EMPTY, Subject, Subscription, switchMap } from 'rxjs';
import { Note } from '../model/note';
import { NoteService } from '../service/note.service';

interface CalendarDay {
  date: Date;
  inMonth: boolean;
  today: boolean;
  notes: Note[];
}

@Component({
  selector: 'app-calendar-note',
  templateUrl: './calendar-note.component.html',
  styleUrls: ['./calendar-note.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CalendarNoteComponent implements OnInit, OnDestroy {
  @Input() editingId: number | null = null;
  @Output() edit = new EventEmitter<number>();
  /** Ngày được bấm để tạo ghi chú mới. */
  @Output() pick = new EventEmitter<Date>();

  readonly weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  month = this.firstOfMonth(new Date());
  days: CalendarDay[] = [];
  now = Date.now();

  private load$ = new Subject<void>();
  private subscription = new Subscription();

  constructor(private noteService: NoteService, private toastr: ToastrService,
              private changeDetector: ChangeDetectorRef) {
  }

  ngOnInit(): void {
    this.subscription = this.load$.pipe(switchMap(() => {
      const start = this.gridStart();
      return this.noteService.calendar(start, this.addDays(start, 42)).pipe(
        catchError((error: HttpErrorResponse) => {
          this.toastr.error(this.noteService.errorMessage(error));
          return EMPTY;
        }));
    })).subscribe(notes => this.build(notes));
    this.reload();
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }

  reload() {
    this.load$.next();
  }

  move(months: number) {
    this.month = new Date(this.month.getFullYear(), this.month.getMonth() + months, 1);
    this.show();
  }

  goToday() {
    this.month = this.firstOfMonth(new Date());
    this.show();
  }

  isOverdue(note: Note): boolean {
    return !note.completed && new Date(note.endDate!).getTime() < this.now;
  }

  trackByTime(_: number, day: CalendarDay) {
    return day.date.getTime();
  }

  trackById(_: number, note: Note) {
    return note.id;
  }

  /** Vẽ ngay tháng mới còn trống, không để ghi chú của tháng cũ nằm sai ngày. */
  private show() {
    this.build([]);
    this.reload();
  }

  private build(notes: Note[]) {
    this.now = Date.now();
    const byDay = new Map<string, Note[]>();
    for (const note of notes) {
      const key = new Date(note.endDate!).toDateString();
      const sameDay = byDay.get(key);
      if (sameDay) {
        sameDay.push(note);
      } else {
        byDay.set(key, [note]);
      }
    }
    const start = this.gridStart();
    const today = new Date().toDateString();
    this.days = Array.from({length: 42}, (_, i) => {
      const date = this.addDays(start, i);
      return {
        date,
        inMonth: date.getMonth() === this.month.getMonth(),
        today: date.toDateString() === today,
        notes: byDay.get(date.toDateString()) || []
      };
    });
    this.changeDetector.markForCheck();
  }

  /** Thứ hai của tuần chứa ngày mồng một. */
  private gridStart(): Date {
    return this.addDays(this.month, -((this.month.getDay() + 6) % 7));
  }

  private addDays(date: Date, days: number): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  }

  private firstOfMonth(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }
}

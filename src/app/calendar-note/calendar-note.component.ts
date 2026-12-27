import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { catchError, EMPTY, finalize, interval, Subject, Subscription, switchMap } from 'rxjs';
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
  /** Ghi chú vừa được kéo sang ngày khác. */
  @Output() moved = new EventEmitter<Note>();

  readonly weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  month = this.firstOfMonth(new Date());
  days: CalendarDay[] = [];
  now = Date.now();
  /** Đang lưu hạn mới: tạm khóa kéo và mở ghi chú, để không dời chồng hay sửa trên hạn cũ. */
  moving = false;
  /** Trên màn hình cảm ứng phải giữ một lúc mới kéo, để còn vuốt cuộn trang được. */
  readonly dragDelay = {touch: 300, mouse: 0};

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
    this.subscription.add(interval(30000).subscribe(() => {
      this.now = Date.now();
      // Trang có thể mở qua nửa đêm
      const today = new Date().toDateString();
      this.days.forEach(day => day.today = day.date.toDateString() === today);
      this.changeDetector.markForCheck();
    }));
    // Vẽ khung lịch ngay, không để trang co lại rồi giãn ra khi dữ liệu về
    this.show();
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

  /** Đổi ngày của hạn chót, giữ nguyên giờ. */
  drop(event: CdkDragDrop<CalendarDay, CalendarDay, Note>) {
    const from = event.previousContainer.data;
    const to = event.container.data;
    if (from === to) {
      return;
    }
    const note = event.item.data;
    const old = new Date(note.endDate!);
    const endDate = new Date(to.date.getFullYear(), to.date.getMonth(), to.date.getDate(),
      old.getHours(), old.getMinutes(), old.getSeconds(), old.getMilliseconds()).toISOString();
    from.notes = from.notes.filter(item => item !== note);
    to.notes = [...to.notes, {...note, endDate}]
      .sort((a, b) => new Date(a.endDate!).getTime() - new Date(b.endDate!).getTime());

    this.moving = true;
    this.noteService.patch(note.id, {endDate}).pipe(finalize(() => {
      this.moving = false;
      this.changeDetector.markForCheck();
      // Tải lại kể cả khi lỗi để ghi chú về đúng ngày thật
      this.reload();
    })).subscribe({
      next: saved => {
        this.toastr.success(`Đã dời hạn sang ${to.date.toLocaleDateString('vi-VN')}`);
        this.moved.emit(saved);
      },
      error: (error: HttpErrorResponse) => this.toastr.error(this.noteService.errorMessage(error))
    });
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

import { Injectable } from '@angular/core';
import { catchError, EMPTY, exhaustMap, mergeMap, Observable, tap, timer } from 'rxjs';
import { Note } from '../model/note';
import { NoteService } from './note.service';

@Injectable({
  providedIn: 'root'
})
export class ReminderService {
  private static readonly INTERVAL_MS = 30000;

  constructor(private noteService: NoteService) { }

  /** Phát từng ghi chú khi tới giờ nhắc. Lỗi mạng thì bỏ qua, lần sau hỏi lại. */
  watch(): Observable<Note> {
    return timer(0, ReminderService.INTERVAL_MS).pipe(
      exhaustMap(() => this.noteService.claimReminders().pipe(catchError(() => EMPTY))),
      mergeMap(notes => notes),
      tap(note => this.notify(note))
    );
  }

  /** Trình duyệt chỉ cho xin quyền ngay sau thao tác của người dùng. */
  requestPermission() {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }

  private notify(note: Note) {
    if (!('Notification' in window) || Notification.permission !== 'granted') {
      return;
    }
    try {
      const notification = new Notification(note.name || note.content?.slice(0, 80) || 'Ghi chú', {
        body: `Hạn chót: ${new Date(note.endDate!).toLocaleString('vi-VN')}`,
        tag: `note-${note.id}`
      });
      notification.onclick = () => window.focus();
    } catch {
      // Chrome trên Android không cho tạo Notification trực tiếp; đã có dải nhắc trong trang
    }
  }
}

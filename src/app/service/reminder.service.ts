import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { catchError, EMPTY, exhaustMap, filter, from, fromEvent, map, merge, mergeMap, Observable, tap, timer } from 'rxjs';
import { Note } from '../model/note';
import { NoteService } from './note.service';

@Injectable({
  providedIn: 'root'
})
export class ReminderService {
  private static readonly INTERVAL_MS = 30000;
  /** Id những lời nhắc đã hiện mà chưa xem, để tải lại trang không bị mất. */
  private static readonly STORAGE_KEY = 'unseenReminders';

  constructor(private noteService: NoteService) { }

  /** Phát lại những lời nhắc chưa xem, rồi phát từng ghi chú khi tới giờ nhắc. */
  watch(): Observable<Note> {
    return merge(this.restore(), this.poll());
  }

  /** Phát danh sách id chưa xem khi một tab khác vừa thay đổi nó. */
  unseenChanges(): Observable<number[]> {
    return fromEvent<StorageEvent>(window, 'storage').pipe(
      filter(event => event.key === ReminderService.STORAGE_KEY),
      map(() => this.unseenIds())
    );
  }

  remember(id: number) {
    this.saveUnseen([...this.unseenIds().filter(item => item !== id), id]);
  }

  forget(ids: number[]) {
    const unseen = this.unseenIds();
    const rest = unseen.filter(id => !ids.includes(id));
    if (rest.length < unseen.length) {
      this.saveUnseen(rest);
    }
  }

  private restore(): Observable<Note> {
    return from(this.unseenIds()).pipe(
      mergeMap(id => this.noteService.get(id).pipe(catchError((error: HttpErrorResponse) => {
        // Lỗi mạng thì giữ lại cho lần mở trang sau
        if (error.status === 404) {
          this.forget([id]);
        }
        return EMPTY;
      })), 4),
      filter(note => {
        // Trong lúc chờ có thể đã xem; hoặc ghi chú đã đóng, bỏ nhắc hay hẹn lại giờ ở nơi khác
        const valid = !note.deleted && !note.archived && !note.completed && note.remindBefore !== null && !note.remindAt;
        if (!valid) {
          this.forget([note.id]);
        }
        return valid && this.unseenIds().includes(note.id);
      })
    );
  }

  private unseenIds(): number[] {
    try {
      const ids = JSON.parse(localStorage.getItem(ReminderService.STORAGE_KEY) || '[]');
      return Array.isArray(ids) ? ids : [];
    } catch {
      return [];
    }
  }

  private saveUnseen(ids: number[]) {
    try {
      localStorage.setItem(ReminderService.STORAGE_KEY, JSON.stringify(ids));
    } catch {
      // Trình duyệt chặn lưu trữ: lời nhắc vẫn hiện, chỉ không còn sau khi tải lại
    }
  }

  /** Lỗi mạng thì bỏ qua, lần sau hỏi lại. */
  private poll(): Observable<Note> {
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

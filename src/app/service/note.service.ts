import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, TimeoutError } from 'rxjs';
import { environment } from '../../environments/environment';
import { BulkAction, NameCount, Note, NoteFilter, NotePage, NotePatch, NoteRequest, NoteStats, NoteView } from '../model/note';

@Injectable({
  providedIn: 'root'
})
export class NoteService {
  private readonly url = `${environment.apiUrl}/notes`;

  constructor(private http: HttpClient) { }

  search(filter: NoteFilter, page: number): Observable<NotePage> {
    let params = new HttpParams().set('page', page);
    for (const [key, value] of Object.entries(filter)) {
      if (value) {
        params = params.set(key, value);
      }
    }
    return this.http.get<NotePage>(`${this.url}/search`, {params});
  }

  stats(): Observable<NoteStats> {
    return this.http.get<NoteStats>(`${this.url}/stats`);
  }

  types(view: NoteView): Observable<NameCount[]> {
    return this.http.get<NameCount[]>(`${this.url}/types`, {params: {view}});
  }

  calendar(from: Date, to: Date): Observable<Note[]> {
    return this.http.get<Note[]>(`${this.url}/calendar`, {params: {from: from.toISOString(), to: to.toISOString()}});
  }

  claimReminders(): Observable<Note[]> {
    return this.http.post<Note[]>(`${this.url}/reminders/claim`, null);
  }

  get(id: number): Observable<Note> {
    return this.http.get<Note>(`${this.url}/${id}`);
  }

  create(note: NoteRequest): Observable<Note> {
    return this.http.post<Note>(`${this.url}/create`, note);
  }

  /** Báo lỗi 412 nếu ghi chú đã khác bản revision; null là ghi đè luôn. */
  update(id: number, note: NoteRequest, revision: number | null): Observable<Note> {
    return this.http.put<Note>(`${this.url}/update`, {...note, revision}, {params: {id}});
  }

  patch(id: number, patch: NotePatch): Observable<Note> {
    return this.http.patch<Note>(`${this.url}/${id}`, patch);
  }

  setItemDone(id: number, itemId: number, done: boolean): Observable<Note> {
    return this.http.patch<Note>(`${this.url}/${id}/checklist/${itemId}`, null, {params: {done}});
  }

  snooze(id: number, until: Date): Observable<Note> {
    return this.http.put<Note>(`${this.url}/${id}/snooze`, null, {params: {until: until.toISOString()}});
  }

  bulk(ids: number[], action: BulkAction, tags?: string[]): Observable<{ updated: number }> {
    return this.http.post<{ updated: number }>(`${this.url}/bulk`, {ids, action, tags});
  }

  reorder(ids: number[]): Observable<void> {
    return this.http.put<void>(`${this.url}/reorder`, ids);
  }

  moveToTrash(id: number): Observable<void> {
    return this.http.get<void>(`${this.url}/delete`, {params: {id}});
  }

  restore(id: number): Observable<Note> {
    return this.http.put<Note>(`${this.url}/${id}/restore`, null);
  }

  deleteForever(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  emptyTrash(): Observable<{ deleted: number }> {
    return this.http.delete<{ deleted: number }>(`${this.url}/trash`);
  }

  errorMessage(error: HttpErrorResponse | TimeoutError): string {
    if (error instanceof TimeoutError) {
      return 'Máy chủ phản hồi quá lâu, hãy tải lại trang để kiểm tra';
    }
    return error.status === 0 ? 'Không kết nối được máy chủ' : error.error?.message || 'Có lỗi xảy ra';
  }
}

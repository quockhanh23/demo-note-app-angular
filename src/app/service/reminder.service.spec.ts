import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Subscription } from 'rxjs';
import { ReminderService } from './reminder.service';

describe('ReminderService', () => {
  const key = 'unseenReminders';
  const due = {deleted: false, archived: false, completed: false, remindBefore: 10, remindAt: null};
  let service: ReminderService;
  let http: HttpTestingController;
  let subscription: Subscription | undefined;

  beforeEach(() => {
    localStorage.removeItem(key);
    TestBed.configureTestingModule({imports: [HttpClientTestingModule]});
    service = TestBed.inject(ReminderService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    subscription?.unsubscribe();
    localStorage.removeItem(key);
  });

  it('should bring back unseen reminders after a reload', () => {
    [1, 2, 3, 4].forEach(id => service.remember(id));
    service.forget([4]);
    const shown: number[] = [];
    subscription = service.watch().subscribe(note => shown.push(note.id));
    http.expectOne(request => request.url.endsWith('/notes/1')).flush({...due, id: 1});
    http.expectOne(request => request.url.endsWith('/notes/2')).flush({...due, id: 2, completed: true});
    http.expectOne(request => request.url.endsWith('/notes/3')).flush(null, {status: 404, statusText: 'Not Found'});
    expect(shown).toEqual([1]);
    expect(localStorage.getItem(key)).toBe('[1]');
  });

  it('should keep unseen reminders when the server is down', () => {
    service.remember(1);
    subscription = service.watch().subscribe();
    http.expectOne(request => request.url.endsWith('/notes/1')).error(new ProgressEvent('error'));
    expect(localStorage.getItem(key)).toBe('[1]');
  });

  it('should ignore broken storage', () => {
    localStorage.setItem(key, '{oops');
    service.remember(5);
    expect(localStorage.getItem(key)).toBe('[5]');
  });
});

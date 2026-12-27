import { DragDropModule } from '@angular/cdk/drag-drop';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatIconModule } from '@angular/material/icon';
import { ToastrModule } from 'ngx-toastr';

import { Note } from '../model/note';
import { CalendarNoteComponent } from './calendar-note.component';

describe('CalendarNoteComponent', () => {
  let component: CalendarNoteComponent;
  let fixture: ComponentFixture<CalendarNoteComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DragDropModule, HttpClientTestingModule, MatIconModule, ToastrModule.forRoot()],
      declarations: [ CalendarNoteComponent ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CalendarNoteComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should start every month grid on Monday and include the first day', () => {
    for (let i = 0; i < 24; i++) {
      component.move(1);
      expect(component.days.length).toBe(42);
      expect(component.days[0].date.getDay()).toBe(1);
      expect(component.days.slice(0, 7).some(day => day.date.getTime() === component.month.getTime())).toBeTrue();
    }
  });

  it('should keep the time of day when a note is dragged to another date', () => {
    component.goToday();
    const [from, to] = component.days;
    const old = new Date(from.date);
    old.setHours(14, 35);
    const note = {id: 7, endDate: old.toISOString()} as Note;
    from.notes = [note];
    component.drop({previousContainer: {data: from}, container: {data: to}, item: {data: note}} as any);

    expect(from.notes).toEqual([]);
    expect(to.notes.length).toBe(1);
    const request = TestBed.inject(HttpTestingController).expectOne(item => item.method === 'PATCH');
    const moved = new Date(request.request.body.endDate);
    expect(moved.toDateString()).toBe(to.date.toDateString());
    expect([moved.getHours(), moved.getMinutes()]).toEqual([14, 35]);
  });
});

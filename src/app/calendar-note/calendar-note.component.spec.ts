import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ToastrModule } from 'ngx-toastr';

import { CalendarNoteComponent } from './calendar-note.component';

describe('CalendarNoteComponent', () => {
  let component: CalendarNoteComponent;
  let fixture: ComponentFixture<CalendarNoteComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, ToastrModule.forRoot()],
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
});

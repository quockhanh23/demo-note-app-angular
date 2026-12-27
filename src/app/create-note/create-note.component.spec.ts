import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastrModule } from 'ngx-toastr';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Note } from '../model/note';
import { CreateNoteComponent } from './create-note.component';

describe('CreateNoteComponent', () => {
  let component: CreateNoteComponent;
  let fixture: ComponentFixture<CreateNoteComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, FormsModule, ToastrModule.forRoot()],
      declarations: [ CreateNoteComponent ],
      schemas: [NO_ERRORS_SCHEMA]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CreateNoteComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should ask before overwriting a note changed elsewhere', () => {
    const http = TestBed.inject(HttpTestingController);
    const confirmSpy = spyOn(window, 'confirm').and.returnValues(false, true);
    component.edit({id: 1, revision: 4, name: 'a', content: '', endDate: null, tags: [], checklist: []} as unknown as Note);
    const respond = (revision: number | null) => {
      const request = http.expectOne(item => item.method === 'PUT');
      expect(request.request.body.revision).toBe(revision);
      return request;
    };

    component.save();
    respond(4).flush({message: ''}, {status: 412, statusText: 'Precondition Failed'});
    expect(component.opened).toBeTrue();

    component.save();
    respond(4).flush({message: ''}, {status: 412, statusText: 'Precondition Failed'});
    respond(null).flush({id: 1});
    expect(component.opened).toBeFalse();
    expect(confirmSpy).toHaveBeenCalledTimes(2);
  });
});

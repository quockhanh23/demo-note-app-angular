import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';

import { AppComponent } from './app.component';
import {ToastrModule} from "ngx-toastr";
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { ListNoteComponent } from './list-note/list-note.component';
import { CreateNoteComponent } from './create-note/create-note.component';
import {DragDropModule} from "@angular/cdk/drag-drop";
import {MatButtonModule} from "@angular/material/button";
import { HeaderComponent } from './header/header.component';
import {MatIconModule} from "@angular/material/icon";
import {FormsModule} from "@angular/forms";
import {HTTP_INTERCEPTORS, HttpClientModule} from "@angular/common/http";
import { CalendarNoteComponent } from './calendar-note/calendar-note.component';
import { NoteTextDirective } from './note-text/note-text.directive';
import { TimeoutInterceptor } from './service/timeout.interceptor';

@NgModule({
  declarations: [
    AppComponent,
    ListNoteComponent,
    CreateNoteComponent,
    HeaderComponent,
    CalendarNoteComponent,
    NoteTextDirective
  ],
  imports: [
    BrowserModule,
    ToastrModule.forRoot({positionClass: 'toast-bottom-left', timeOut: 3000, maxOpened: 2, autoDismiss: true}),
    BrowserAnimationsModule,
    DragDropModule,
    MatButtonModule,
    MatIconModule,
    FormsModule,
    HttpClientModule,
  ],
  providers: [{provide: HTTP_INTERCEPTORS, useClass: TimeoutInterceptor, multi: true}],
  bootstrap: [AppComponent]
})
export class AppModule { }

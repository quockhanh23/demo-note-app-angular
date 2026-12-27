import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import {ToastrModule} from "ngx-toastr";
import { TestComponent } from './test/test.component';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import {NgbModule} from "@ng-bootstrap/ng-bootstrap";
import { ListNoteComponent } from './list-note/list-note.component';
import { CreateNoteComponent } from './create-note/create-note.component';
import {DragDropModule} from "@angular/cdk/drag-drop";
import {MatButtonModule} from "@angular/material/button";
import { HeaderComponent } from './header/header.component';
import { FooterComponent } from './footer/footer.component';
import {MatIconModule} from "@angular/material/icon";
import {FormsModule} from "@angular/forms";
import {HTTP_INTERCEPTORS, HttpClientModule} from "@angular/common/http";
import { CalendarNoteComponent } from './calendar-note/calendar-note.component';
import { TimeoutInterceptor } from './service/timeout.interceptor';

@NgModule({
  declarations: [
    AppComponent,
    TestComponent,
    ListNoteComponent,
    CreateNoteComponent,
    HeaderComponent,
    FooterComponent,
    CalendarNoteComponent
  ],
  imports: [
    BrowserModule,
    AppRoutingModule,
    ToastrModule.forRoot({positionClass: 'toast-bottom-left', timeOut: 3000, maxOpened: 2, autoDismiss: true}),
    BrowserAnimationsModule,
    NgbModule,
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

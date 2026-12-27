import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, timeout } from 'rxjs';

/** Không để một yêu cầu bị treo khóa giao diện mãi. */
@Injectable()
export class TimeoutInterceptor implements HttpInterceptor {
  static readonly LIMIT_MS = 15000;

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    return next.handle(request).pipe(timeout(TimeoutInterceptor.LIMIT_MS));
  }
}

import { Component, EventEmitter, Input, Output } from '@angular/core';

export type ViewMode = 'list' | 'calendar';

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.css']
})
export class HeaderComponent {
  @Input() mode: ViewMode = 'list';
  @Output() modeChange = new EventEmitter<ViewMode>();
  /** Ẩn nút tạo khi form đang mở. */
  @Input() canCreate = true;
  @Output() create = new EventEmitter<void>();

  get today(): string {
    return new Date().toLocaleDateString('vi-VN', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
  }
}

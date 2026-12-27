import { Directive } from '@angular/core';

/** Biểu tượng Material, viết tên biểu tượng bên trong: <app-icon>edit</app-icon>. */
@Directive({
  selector: 'app-icon',
  // notranslate: trình duyệt dịch trang sẽ làm hỏng tên biểu tượng
  host: {class: 'material-icons notranslate', 'aria-hidden': 'true'}
})
export class IconDirective {
}

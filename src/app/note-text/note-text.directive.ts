import { Directive, ElementRef, Input, OnChanges, SecurityContext } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { MarkdownService } from '../service/markdown.service';
import { highlight } from './highlight';

/** Hiện chữ của ghi chú, tô sáng từ khóa và định dạng Markdown nếu cần. */
@Directive({
  selector: '[appNoteText]'
})
export class NoteTextDirective implements OnChanges {
  @Input('appNoteText') text: string | null = '';
  @Input() keyword = '';
  @Input() markdown = false;

  constructor(private element: ElementRef<HTMLElement>, private markdownService: MarkdownService,
              private sanitizer: DomSanitizer) {
  }

  ngOnChanges(): void {
    this.render();
    if (this.markdown && this.text && !this.markdownService.toHtml) {
      // Không tải được thư viện thì vẫn đọc được chữ thường
      this.markdownService.load().then(() => this.render(), () => undefined);
    }
  }

  private render() {
    const element = this.element.nativeElement;
    const toHtml = this.markdown ? this.markdownService.toHtml : undefined;
    element.classList.toggle('markdown', !!toHtml);
    if (toHtml) {
      element.innerHTML = this.sanitizer.sanitize(SecurityContext.HTML, toHtml(this.text || '')) || '';
      element.querySelectorAll('a').forEach(link => {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      });
    } else {
      element.textContent = this.text;
    }
    if (this.keyword) {
      highlight(element, this.keyword);
    }
    this.scrollToMatch(element);
  }

  /** Khung nội dung có thanh cuộn riêng nên từ khóa có thể nằm khuất bên dưới. */
  private scrollToMatch(element: HTMLElement) {
    element.scrollTop = 0;
    const mark = this.keyword ? element.querySelector('mark') : null;
    if (mark) {
      const box = element.getBoundingClientRect();
      const match = mark.getBoundingClientRect();
      if (match.bottom > box.bottom) {
        element.scrollTop = match.top - box.top - box.height / 3;
      }
    }
  }
}

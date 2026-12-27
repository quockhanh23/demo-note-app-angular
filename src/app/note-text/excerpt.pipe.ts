import { Pipe, PipeTransform } from '@angular/core';
import { findMatches } from './highlight';

/** Nội dung dài hơn mức này chỉ hiện một đoạn trong danh sách. */
export const EXCERPT_LENGTH = 3000;

/** Lấy đoạn đầu của nội dung dài, hoặc đoạn có từ khóa nếu từ khóa nằm phía sau. */
@Pipe({name: 'excerpt'})
export class ExcerptPipe implements PipeTransform {
  transform(text: string | null, keyword = ''): string | null {
    if (!text || text.length <= EXCERPT_LENGTH) {
      return text;
    }
    const head = this.cut(text);
    const match = keyword ? findMatches(text, keyword)[0] : undefined;
    if (!match || match[1] <= head.length) {
      return head;
    }
    // Bắt đầu từ đầu dòng chứa từ khóa, dòng quá dài thì từ khoảng trắng gần đó
    const near = Math.max(0, match[0] - 200);
    const line = text.lastIndexOf('\n', match[0] - 1) + 1;
    const space = text.indexOf(' ', near) + 1;
    const start = line >= near ? line : space && space <= match[0] ? space : match[0];
    return '…\n\n' + this.cut(text.slice(start));
  }

  /** Cắt ở cuối dòng hoặc cuối từ, để không đứt giữa cú pháp Markdown hay giữa một ký tự. */
  private cut(text: string): string {
    if (text.length <= EXCERPT_LENGTH) {
      return text;
    }
    const part = text.slice(0, EXCERPT_LENGTH);
    const end = [part.lastIndexOf('\n'), part.lastIndexOf(' ')].find(index => index > EXCERPT_LENGTH / 2);
    return end ? part.slice(0, end) : part.replace(/[\uD800-\uDBFF]$/, '');
  }
}

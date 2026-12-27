import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class MarkdownService {
  /** Chỉ có sau khi load() xong. */
  toHtml?: (text: string) => string;
  private loading?: Promise<void>;

  /** Tải thư viện khi cần, để trang mở lần đầu không phải chờ. */
  load(): Promise<void> {
    this.loading ??= import('marked').then(({marked}) => {
      // marked bỏ qua cú pháp khi hàm trả về undefined, nhưng kiểu dữ liệu của nó chưa khai báo điều này
      const skip = () => undefined as unknown as false;
      marked.use({
        breaks: true,
        headerIds: false,
        mangle: false,
        // Ghi chú thụt đầu dòng không thành khối code, thẻ HTML hiện nguyên văn,
        // dòng "[Lan]: ..." không bị ẩn vì tưởng là khai báo liên kết
        tokenizer: {
          code: skip,
          html: skip,
          tag: skip,
          def: skip
        },
        renderer: {
          checkbox: checked => checked ? '☑ ' : '☐ '
        }
      });
      this.toHtml = text => marked.parse(text);
    }).catch(error => {
      this.loading = undefined;
      throw error;
    });
    return this.loading;
  }
}

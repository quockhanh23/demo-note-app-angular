import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MarkdownService } from '../service/markdown.service';
import { findMatches } from './highlight';
import { NoteTextDirective } from './note-text.directive';

@Component({template: '<div [appNoteText]="text" [keyword]="keyword" [markdown]="markdown"></div>'})
class HostComponent {
  text = '';
  keyword = '';
  markdown = true;
}

describe('NoteTextDirective', () => {
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({declarations: [HostComponent, NoteTextDirective]}).compileComponents();
    await TestBed.inject(MarkdownService).load();
    fixture = TestBed.createComponent(HostComponent);
  });

  function render(text: string, keyword = '', markdown = true): HTMLElement {
    Object.assign(fixture.componentInstance, {text, keyword, markdown});
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('div');
  }

  it('should match without accents and case, like the search does', () => {
    const marked = (text: string, keyword: string) => findMatches(text, keyword).map(([a, b]) => text.slice(a, b));
    expect(marked('Việc nhà, VIEC khác', 'viec')).toEqual(['Việc', 'VIEC']);
    expect(marked('Đi chợ', 'di')).toEqual(['Đi']);
    expect(marked('Việc'.normalize('NFD') + ' x', 'việc')).toEqual(['Việc'.normalize('NFD')]);
    expect(marked('😀 abc', 'b')).toEqual(['b']);
    expect(marked('abc', '  ')).toEqual([]);
  });

  it('should render markdown and highlight inside it', () => {
    const element = render('**đậm** và [liên kết](https://example.com)', 'dam');
    expect(element.querySelector('strong mark')?.textContent).toBe('đậm');
    expect(element.querySelector('a')?.target).toBe('_blank');
  });

  it('should keep HTML, indentation and unsafe links harmless', () => {
    const element = render('    thụt\n<img src=x onerror=alert(1)>\n[x](javascript:alert(1))');
    expect(element.querySelector('img, pre')).toBeNull();
    expect(element.textContent).toContain('    thụt');
    expect(element.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(element.querySelector('a')?.getAttribute('href')).toMatch(/^unsafe:/);
  });

  it('should highlight thousands of matches quickly', () => {
    const start = performance.now();
    const element = render('Việc **cần** làm '.repeat(5000), 'viec');
    expect(element.querySelectorAll('mark').length).toBe(5000);
    expect(performance.now() - start).toBeLessThan(3000);
  });

  it('should not hide lines that look like link definitions', () => {
    expect(render('[Lan]: goidien\n\n[TODO]: https://example.com').textContent).toContain('[Lan]: goidien');
    expect(fixture.nativeElement.textContent).toContain('[TODO]: https://example.com');
  });

  it('should show plain text as is when markdown is off', () => {
    expect(render('**a** <b>', 'a', false).innerHTML).toBe('**<mark>a</mark>** &lt;b&gt;');
  });
});

import { ExcerptPipe, EXCERPT_LENGTH } from './excerpt.pipe';

describe('ExcerptPipe', () => {
  const pipe = new ExcerptPipe();
  const long = 'một dòng ghi chú\n'.repeat(1000);

  it('should keep short notes unchanged', () => {
    expect(pipe.transform(null)).toBeNull();
    expect(pipe.transform('a'.repeat(EXCERPT_LENGTH))).toBe('a'.repeat(EXCERPT_LENGTH));
  });

  it('should cut long notes at the end of a line', () => {
    const result = pipe.transform(long)!;
    expect(result.length).toBeLessThanOrEqual(EXCERPT_LENGTH);
    expect(result.endsWith('ghi chú')).toBeTrue();
    expect(pipe.transform('a'.repeat(EXCERPT_LENGTH - 1) + '😀')).toBe('a'.repeat(EXCERPT_LENGTH - 1));
  });

  it('should show the part that matches the search', () => {
    expect(pipe.transform(long + 'mua Sữa tươi\n' + long, 'sua')).toMatch(/^…\n\nmua Sữa tươi\n/);
    expect(pipe.transform('x'.repeat(9000) + 'Sữa' + 'x'.repeat(9000), 'sua')).toMatch(/^…\n\nSữax/);
    expect(pipe.transform(long, 'dong')).toBe(pipe.transform(long));
  });
});

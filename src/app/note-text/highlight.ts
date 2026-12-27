/** Bỏ dấu và chữ hoa giống cách MySQL so khớp khi tìm kiếm. */
function fold(char: string): string {
  return char.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd');
}

/** Các đoạn [đầu, cuối) trong text khớp với keyword. */
export function findMatches(text: string, keyword: string): [number, number][] {
  const needle = Array.from(keyword.trim(), fold).join('');
  if (!needle) {
    return [];
  }
  let folded = '';
  // Vị trí trong text của từng ký tự trong folded
  const starts: number[] = [];
  let offset = 0;
  for (const char of text) {
    const value = fold(char);
    folded += value;
    for (let i = 0; i < value.length; i++) {
      starts.push(offset);
    }
    offset += char.length;
  }
  starts.push(text.length);

  const matches: [number, number][] = [];
  for (let at = folded.indexOf(needle); at >= 0; at = folded.indexOf(needle, at + needle.length)) {
    matches.push([starts[at], starts[at + needle.length]]);
  }
  return matches;
}

/** Bọc thẻ mark quanh những chỗ khớp trong các nút chữ của element. */
export function highlight(element: HTMLElement, keyword: string) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    nodes.push(walker.currentNode as Text);
  }
  for (const node of nodes) {
    // Từ cuối lên đầu để vị trí của những đoạn còn lại không đổi
    for (const [start, end] of findMatches(node.data, keyword).reverse()) {
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, end);
      range.surroundContents(document.createElement('mark'));
    }
  }
}

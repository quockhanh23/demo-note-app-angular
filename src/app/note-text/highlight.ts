/** Bỏ dấu và chữ hoa giống cách MySQL so khớp khi tìm kiếm. */
function fold(char: string): string {
  // Đa số ký tự không có dấu, bỏ qua sớm cho nhanh
  if (char < '\x80') {
    return char.toLowerCase();
  }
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
    const matches = findMatches(node.data, keyword);
    if (!matches.length) {
      continue;
    }
    // Dựng sẵn rồi thay một lần; chèn từng chỗ bằng Range làm treo trang khi có hàng nghìn chỗ khớp
    const parts: (string | HTMLElement)[] = [];
    let last = 0;
    for (const [start, end] of matches) {
      const mark = document.createElement('mark');
      mark.textContent = node.data.slice(start, end);
      parts.push(node.data.slice(last, start), mark);
      last = end;
    }
    parts.push(node.data.slice(last));
    node.replaceWith(...parts.filter(part => part !== ''));
  }
}

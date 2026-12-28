function last(items: Slice<string>): borrow<string, items> { return items[items.count - 1]; }
export function list(items: string[]): borrow<string, items> { return last(items); }
export function array(items: string[3]): borrow<string, items> { return last(items); }
export function slice(items: Slice<string>): borrow<string, items> { return last(items); }

function last(items: Indexed<string>): borrow<string, items> { return items.at(items.count() - 1); }
export function list(items: string[]): borrow<string, items> { return last(items); }
export function array(items: string[3]): borrow<string, items> { return last(items); }
export function slice(items: Slice<string>): borrow<string, items> { return last(items); }
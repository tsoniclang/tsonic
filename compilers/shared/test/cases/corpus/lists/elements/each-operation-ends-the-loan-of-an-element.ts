function use(s: string): void {}
export function pop(a: mut<string[]>): void { const s: borrow<string> = a[0]; a.pop(); use(s); }
export function remove(a: mut<string[]>): void { const s: borrow<string> = a[0]; a.remove(1); use(s); }
export function clear(a: mut<string[]>): void { const s: borrow<string> = a[0]; a.clear(); use(s); }
export function reserve(a: mut<string[]>): void { const s: borrow<string> = a[0]; a.reserve(9); use(s); }
export function resize(a: mut<string[]>): void { const s: borrow<string> = a[0]; a.resize(9, "x"); use(s); }
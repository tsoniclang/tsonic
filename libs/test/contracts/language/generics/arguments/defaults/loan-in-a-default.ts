import { byteCount } from "common:text";
class R { text: borrow<string>; constructor(text: string) { this.text = text; } }
class M<T = R> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
class N<T = M> { items: T[]; constructor(items: owned<T[]>) { this.items = move(items); } }
function g(s: string): N { return new N([new M(new R(s))]); }
export function run(): uint32 { let t = "abc"; const n = g(t); return n.items[0].item.text.byteCount(); }
export function f(): uint32 { let t = "abc"; const n = g(t); t = "x"; return n.items[0].item.text.byteCount(); }
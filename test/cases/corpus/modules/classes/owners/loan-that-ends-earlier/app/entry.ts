import { Deque } from "lib";
class View { readonly t: borrow<string, a>; constructor(a: string) { this.t = a; } }
export function run(t: string): uint32 { let d = new Deque<View>(); { const s = t + "b"; d.push(new View(s)); } return d.count(); }
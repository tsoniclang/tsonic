import { isEmpty } from "common:text";
class Editor { n: mut<string, n>; constructor(n: mut<string>) { this.n = n; } }
class Pair { a: string; b: string; constructor(a: string, b: string) { this.a = a; this.b = b; } }
class View { n: borrow<string, n>; constructor(n: string) { this.n = n; } }
class Box { v: origins<View, v>; constructor(v: owned<View>) { this.v = move(v); } }
export function run(): string {
    let p = `p ${1}`; let other = `other ${3}`; const flag = p.isEmpty();
    let e = new Editor(p);
    let v = new View(other);
    if (flag) { v = new View(e.n); } else { p = `changed`; }
    return v.n;
}
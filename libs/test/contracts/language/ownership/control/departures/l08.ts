import { isEmpty } from "common:text";
class Editor { n: mut<string, n>; constructor(n: mut<string>) { this.n = n; } }
class Pair { a: string; b: string; constructor(a: string, b: string) { this.a = a; this.b = b; } }
class View { n: borrow<string, n>; constructor(n: string) { this.n = n; } }
class Box { v: origins<View, v>; constructor(v: owned<View>) { this.v = move(v); } }
export function run(): string {
    let p = new Pair(`a ${1}`, `b ${2}`); let other = `other ${3}`; const flag = p.b.isEmpty();
    let q: mut<Pair> = p;
    let e = new Editor(q.a);
    if (flag) { p.b = `new`; e = new Editor(other); }
    e.n = `written`;
    return `${p.a} ${other}`;
}
import { tied } from "tied";
interface Run { run(k: () => void): void; }
class H implements Run { constructor() {} run(k: () => void): void { tied(); k(); } }
class A<T extends Run> { t: T; constructor(t: owned<T>) { this.t = move(t); } m(k: () => void): void { this.t.run(k); } }
function send<T extends Send>(t: T): void {}
function f(a: A<H>): void { send(a); }
export function main(): void {}
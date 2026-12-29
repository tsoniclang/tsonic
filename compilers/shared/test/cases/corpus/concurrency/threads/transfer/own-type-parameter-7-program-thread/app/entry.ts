import { tied } from "tied";
class Box<X> { constructor() {} go(k: () => void): void { tied(); k(); } }
class B { constructor() {} m<U extends Send>(u: U): void { const own = new Box<U>(); send(own); } }
function send<T extends Send>(t: T): void {}
export function f(b: B): void { b.m(1); }
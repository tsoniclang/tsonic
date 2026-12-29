import { tied } from "tied";
class H { constructor() {} run(k: () => void): void { tied(); k(); } }
class B { constructor() {} m<U extends Send>(u: U): void { send(u); } }
function send<T extends Send>(t: T): void {}
export function f(b: B, own: H): void { b.m(own); }
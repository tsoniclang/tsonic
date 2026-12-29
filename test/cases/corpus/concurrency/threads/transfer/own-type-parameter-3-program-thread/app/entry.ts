import { tied } from "tied";
interface Run { run(k: () => void): void; }
class G implements Run { constructor() {} run(k: () => void): void { } }
class B { constructor() {} m<U extends Run>(u: U, k: () => void): void { tied(); u.run(k); } }
function send<T extends Send>(t: T): void {}
export function f(own: B, g: G): void { own.m(g, (): void => {}); send(own); }
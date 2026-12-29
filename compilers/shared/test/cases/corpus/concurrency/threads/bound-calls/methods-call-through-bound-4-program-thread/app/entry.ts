import { tied } from "tied";
interface Run { run(k: () => void): void; }
class A { constructor() {} m<U extends Run & Send>(u: U, k: () => void): void { tied(); u.run(k); } }
function send<T extends Send>(t: T): void {}
function f(a: A): void { send(a); }
export function main(): void {}
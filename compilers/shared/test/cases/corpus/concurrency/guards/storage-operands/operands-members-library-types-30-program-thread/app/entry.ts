import { tied } from "tied";
function send<T extends Send>(t: T): void {}
class A { m(k: () => void): void { tied(); k(); } }
function f(a: A): void { send(a); send(a); send<A>(a); }
export function main(): void {}
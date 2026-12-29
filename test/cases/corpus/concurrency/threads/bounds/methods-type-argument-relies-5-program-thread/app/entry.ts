import { tied } from "tied";
function send<T extends Send>(t: T): void {}
class A { private m(k: () => void): void { tied(); k(); } }
function f(a: A): void { send<A>(a); send(a); }
export function main(): void {}
import { tied } from "tied";
function send<T extends Send>(t: T): void {}
function call(k: () => void): void { tied(); k(); }
class A { m(): void { call((): void => {}); } }
function f(a: A): void { send<A>(a); }
export function main(): void {}
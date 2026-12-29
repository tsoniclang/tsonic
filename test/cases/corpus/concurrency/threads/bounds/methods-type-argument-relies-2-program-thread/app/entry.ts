import { tied } from "tied";
function send<T extends Send>(t: T): void {}
interface I { m(): int32; }
class A { m(i: I): int32 { tied(); return i.m(); } }
function f(a: A): void { send<A>(a); }
export function main(): void {}
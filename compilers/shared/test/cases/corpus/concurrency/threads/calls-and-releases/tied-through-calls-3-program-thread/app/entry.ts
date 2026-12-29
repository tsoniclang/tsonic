import { tied } from "tied";
function send<T extends Send>(t: T): void {}
export function f(own: A): void { send(own); }
class A { constructor() {} m(k: () => void): void { one(k, 9); } }
function one(k: () => void, n: int32): void { if (n > 0) two(k, n - 1); }
function two(k: () => void, n: int32): void { if (n > 0) one(k, n - 1); tied(); k(); }
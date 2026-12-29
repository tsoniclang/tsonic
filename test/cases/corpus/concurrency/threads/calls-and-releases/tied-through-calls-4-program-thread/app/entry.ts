import { tied } from "tied";
function send<T extends Send>(t: T): void {}
function two(k: () => void, n: int32): void { if (n > 0) one(k, n - 1); tied(); k(); }
function one(k: () => void, n: int32): void { if (n > 0) two(k, n - 1); }
class A { constructor() {} m(k: () => void): void { one(k, 9); } }
export function f(own: A): void { send(own); }
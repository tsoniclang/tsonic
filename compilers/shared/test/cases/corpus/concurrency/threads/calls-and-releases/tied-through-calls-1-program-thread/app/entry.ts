import { tied } from "tied";
function send<T extends Send>(t: T): void {}
export function f(own: A): void { send(own); }
class A { constructor() {} m(k: () => void): void { one(k); } }
function one(k: () => void): void { two(k); }
function two(k: () => void): void { tied(); k(); }
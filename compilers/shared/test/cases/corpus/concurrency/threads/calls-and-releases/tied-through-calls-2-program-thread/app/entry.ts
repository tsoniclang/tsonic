import { tied } from "tied";
function send<T extends Send>(t: T): void {}
function two(k: () => void): void { tied(); k(); }
function one(k: () => void): void { two(k); }
class A { constructor() {} m(k: () => void): void { one(k); } }
export function f(own: A): void { send(own); }
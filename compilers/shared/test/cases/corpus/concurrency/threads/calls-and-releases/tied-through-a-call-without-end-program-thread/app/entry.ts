import { tied } from "tied";
function send<T extends Send>(t: T): void {}
class A { constructor() {} m(k: () => void): void { one(k); } }
function one(k: () => void): never { while (true) { try { tied(); k(); } catch (e) { } } }
export function f(own: A): void { send(own); }
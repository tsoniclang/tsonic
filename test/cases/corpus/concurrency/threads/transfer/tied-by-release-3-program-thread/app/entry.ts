import { tied } from "tied";
function send<T extends Send>(t: T): void {}
export function f(own: A): void { send(own); }
class A { constructor() {} m(k: owned<() => void>): void { const g = move((): void => { tied(); k(); }); } }
import { tied } from "tied";
class A<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } m(k: () => void): void { tied(); k(); } }
function send<T extends Send>(t: T): void {}
function f<U extends Send>(a: A<U>): void { send(a); }
export function main(): void {}
import { attr, native } from "lang:attributes";
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }));
export declare function tied(): void;
function send<T extends Sendable>(x: T): void {}
function a(): void { tied(); }
function b(): void { tied(); }
class A { go(): void { a(); b(); } }
export function go(x: A): void { send(x); }
export function unrelated(): void { b(); }
export function main(): void {}
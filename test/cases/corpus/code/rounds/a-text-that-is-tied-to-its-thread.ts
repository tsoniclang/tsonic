import { FunctionAst, TypeAst, TypeReference } from "foreign";
import { attr, native } from "lang:attributes";
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }));
declare function tied(): void;
function held(): int32 { tied(); return 1; }
function send<T extends Send>(t: T): void {}
class Box<T> {
    value: T;
    constructor(value: owned<T>) { this.value = move(value); }
    keep(): int32 { return code<() => int32>({ text: "() => held()", types: [] })(); }
}
export function f(b: Box<int32>): void { send<Box<int32>>(b); }
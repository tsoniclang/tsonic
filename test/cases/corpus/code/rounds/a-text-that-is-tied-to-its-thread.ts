import { FunctionAst, TypeAst, TypeReference } from "foreign";
interface Go { go(): void; }
function make(): Go { while (true) {} }
function held(): int32 { const g = make(); return 1; }
function send<T extends Send>(t: T): void {}
class Box<T> {
    value: T;
    constructor(value: owned<T>) { this.value = move(value); }
    keep(): int32 { return code<() => int32>({ text: "() => held()", types: [] })(); }
}
export function f(b: Box<int32>): void { send<Box<int32>>(b); }
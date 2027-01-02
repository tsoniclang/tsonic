import test from "node:test";
import { run } from "../../support/generated-program.mjs";

test("an arrow that reads the identity of a parameter answers for each application", () => {
    run(`import { typeid } from "lang:ast";
function key<T>(): uint32 { return typeid<T>(); }
function readKey<T>(unused: T): uint32 {
    const read = (): uint32 => typeid<T>();
    return read();
}
export function main(): void {
    if (readKey<int32>(1) !== typeid<int32>()) throw new Error("first");
    if (readKey<string>("a") !== typeid<string>()) throw new Error("second");
}
`);
});

test("so does an arrow inside an arrow", () => {
    run(`import { typeid } from "lang:ast";
function key<T>(): uint32 { return typeid<T>(); }
function readKey<T>(unused: T): uint32 {
    const read = (): uint32 => { const inner = (): uint32 => typeid<T>(); return inner(); };
    return read();
}
export function main(): void {
    if (readKey<int32>(1) !== typeid<int32>()) throw new Error("first");
    if (readKey<string>("a") !== typeid<string>()) throw new Error("second");
}
`);
});

test("and an arrow that calls a function with the parameter", () => {
    run(`import { typeid } from "lang:ast";
function key<T>(): uint32 { return typeid<T>(); }
function readKey<T>(unused: T): uint32 {
    const read = (): uint32 => { const inner = (): uint32 => key<T>(); return inner(); };
    return read();
}
export function main(): void {
    if (readKey<int32>(1) !== typeid<int32>()) throw new Error("first");
    if (readKey<string>("a") !== typeid<string>()) throw new Error("second");
}
`);
});

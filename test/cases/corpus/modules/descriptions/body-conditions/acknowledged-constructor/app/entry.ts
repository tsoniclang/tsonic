import { attr, native } from "lang:attributes";
attr({ constructor: native({ requires: { text: "the input is valid" } }) });
class Box { value: int32; constructor(v: int32) { this.value = v; } get(): int32 { return this.value; } static read(v: int32): int32 { return v; } }
export function run(): int32 { return unsafe(() => new Box(7)).value; }
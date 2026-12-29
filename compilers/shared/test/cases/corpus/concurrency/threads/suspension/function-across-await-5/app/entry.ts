import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "program", requires: "nothing" }));
export declare function local(): int32;
async function w(): Task<int32> { return 1; }
export async function f(): Task<int32> {
  const h: () => int32 = local; const g = move((): int32 => h()); const a = await w(); return a + g();
}
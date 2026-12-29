import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: { text: "hold the lease" } }));
declare function reserve(): int32;

export function run(): int32 { return reserve(); }

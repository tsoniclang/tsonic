import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any" }));
export declare function size(path: string): int32;
export function run(): int32 { return size("x"); }

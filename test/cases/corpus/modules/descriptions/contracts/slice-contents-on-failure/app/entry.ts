import { attr, native } from "lang:attributes";
attr(native({ fails: true, thread: "any", requires: "nothing" }), { s: native({ escapes: "no", writes: ["none", "contents"] }) });
export declare function inspect(s: mut<Slice<uint8>>): void;
export function main(): void {}

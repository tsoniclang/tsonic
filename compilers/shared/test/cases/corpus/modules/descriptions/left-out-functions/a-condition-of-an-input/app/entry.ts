import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ requires: { text: "x is true" } }) });
export declare function a(x: boolean): void;
attr(native({ fails: false, thread: "any", requires: "nothing" }));
export declare function b(): void;
export function f(): void { unsafe(() => a(true)); b(); }
import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: { text: "" } }));
export declare function a(x: boolean): void;
attr(native({ fails: false, thread: "any", requires: "nothing" }));
export declare function b(): void;
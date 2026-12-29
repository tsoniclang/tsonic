import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: "nothing", types: [{ takes: "plain" }] }), { x: native({ keeps: true, calls: ["during"], accepts: "native" }) });
export declare function take<T>(x: owned<T>): void;
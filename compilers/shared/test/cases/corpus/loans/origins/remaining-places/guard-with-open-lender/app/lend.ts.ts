import { attr, native } from "lang:attributes";
import { Data } from "./native.ts";
attr(native({ fails: false, thread: "any", requires: "nothing", reenters: false }), { p: native({ escapes: "result" }) });
export declare function get<T>(p: T): borrow<Data, p>;

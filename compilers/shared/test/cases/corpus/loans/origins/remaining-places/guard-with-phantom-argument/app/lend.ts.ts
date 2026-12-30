import { attr, native } from "lang:attributes";
import { Data } from "./native.ts";
class Tag<T> { constructor() {} }
attr(native({ fails: false, thread: "any", requires: "nothing", reenters: false }), { p: native({ escapes: "result" }) });
export declare function get<T>(p: Tag<T>): borrow<Data, p>;

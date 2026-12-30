import { attr, native } from "lang:attributes";
import { Key, Data } from "./native.ts";
attr(native({ fails: false, thread: "any", requires: "nothing", reenters: false }), { p: native({ escapes: "result" }) });
export declare function get(p: Key): borrow<Data, p>;

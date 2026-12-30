import { attr, native } from "lang:attributes";
import { Permit, Data } from "./native.ts";
attr(native({ fails: false, thread: "any", requires: "nothing", reenters: false }), { p: native({ escapes: "result" }) });
export declare function get(p: Permit): borrow<Data, p>;

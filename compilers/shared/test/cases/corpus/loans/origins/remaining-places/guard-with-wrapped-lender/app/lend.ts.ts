import { attr, native } from "lang:attributes";
import { Permit, Data } from "./native.ts";
class Wrap<T> { inner: T; constructor(x: owned<T>) { this.inner = move(x); } }
attr(native({ fails: false, thread: "any", requires: "nothing", reenters: false }), { p: native({ escapes: "result" }) });
export declare function get(p: Wrap<Permit>): borrow<Data, p>;

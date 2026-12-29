import { attr, native } from "lang:attributes";
attr(native({ category: "handle" }), { get: native({ fails: false, thread: "any", requires: "nothing", receiver: { escapes: "result" } }) });
export declare class S implements ImplicitlyCopyable { get<T>(): T; }
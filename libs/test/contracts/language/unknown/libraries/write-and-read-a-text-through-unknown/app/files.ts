import { attr, native } from "lang:attributes";
import { Unknown } from "common:interop";
attr(native({ fails: false, thread: "any", requires: "nothing" }));
export declare function get(key: string): Unknown;
attr(native({ fails: false, thread: "any", requires: "nothing" }), { value: native({ escapes: "no" }) });
export declare function put(key: string, value: Unknown): void;

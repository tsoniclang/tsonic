import { attr, native } from "lang:attributes";

attr(native({ fails: false, thread: "any", requires: "nothing" }));
export declare function get(): Shared<Mutex<(() => void) | null>>;
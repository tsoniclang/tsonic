import { Arc } from "common:arc";
import { Mutex } from "common:mutex";
import { attr, native } from "lang:attributes";

attr(native({ fails: false, thread: "any", requires: "nothing" }));
export declare function get(): Arc<Mutex<(() => void) | null>>;
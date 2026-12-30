import { attr, native } from "lang:attributes";
import { now as readClock } from "./native/clock.rs";

attr(native({ binds: readClock, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function now(real: boolean): int64;

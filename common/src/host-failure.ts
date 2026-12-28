import { attr, native } from "lang:attributes";
import type { HostFailure } from "./failure";

attr(native({ runtime: "failure.detail", fails: false, reenters: false, thread: "any", requires: "nothing" }), { e: native({ escapes: "no" }) });
export declare function hostFailure(e: Error): HostFailure | null;
attr(native({ runtime: "failure.claim", fails: false, reenters: false, thread: "any", requires: "nothing" }), { error: native({ escapes: "no", writes: ["contents", "none"] }) });
export declare function claim(error: mut<Error>): boolean;
attr(native({ runtime: "failure.damaged", fails: false, ends: false, reenters: false, thread: "any", requires: "nothing" }), { message: native({ escapes: "no" }) });
export declare function damaged(message: string): never;

import { Diagnostics } from "./Diagnostics.cs";
import { attr, native } from "lang:attributes";
import type { HostFailure } from "common:failure";

attr(native({ binds: Diagnostics.message, thread: "any", requires: "nothing", reenters: false }),
    { error: native({ escapes: "no" }) });
export declare function message(error: Error): string;
export declare function hostFailure(error: Error): HostFailure | null;
attr(native({ runtime: "failure.claim", thread: "any", requires: "nothing", fails: false, reenters: false }),
    { error: native({ escapes: "no", writes: ["replace", "none"] }) });
export declare function claim(error: mut<Error>): boolean;
attr(native({ binds: Diagnostics.damaged, thread: "any", requires: "nothing", reenters: false }),
    { message: native({ escapes: "no" }) });
export declare function damaged(message: string): never;
attr(native({ binds: Diagnostics.stack, thread: "any", requires: "nothing", reenters: false }));
export declare function stack(): string;

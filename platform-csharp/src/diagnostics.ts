import { Diagnostics, Fault as NativeFault } from "./native/Diagnostics.cs";
import { attr, native } from "lang:attributes";

attr(native({ binds: NativeFault, category: "owner", release: "platform" }), {
    kind: native({ receiver: { escapes: "no" }, thread: "any", requires: "nothing", fails: false, reenters: false }),
    code: native({ receiver: { escapes: "no" }, thread: "any", requires: "nothing", fails: false, reenters: false }),
    name: native({ receiver: { escapes: "no" }, thread: "any", requires: "nothing", fails: false, reenters: false })
});
export declare class Fault {
    private constructor();
    kind(): uint32;
    code(): int32 | null;
    name(): string | null;
}

attr(native({ binds: Diagnostics.fault, thread: "any", requires: "nothing", fails: false, reenters: false }),
    { error: native({ escapes: "no" }) });
export declare function fault(error: Error): Fault | null;

attr(native({ runtime: "failure.claim", thread: "any", requires: "nothing", fails: false, reenters: false }),
    { error: native({ escapes: "no", writes: ["contents", "none"] }) });
export declare function claim(error: mut<Error>): boolean;
attr(native({ binds: Diagnostics.damaged, thread: "any", requires: "nothing", fails: false, reenters: false }),
    { message: native({ escapes: "no" }) });
export declare function damaged(message: string): never;
attr(native({ binds: Diagnostics.stack, thread: "any", requires: "nothing", fails: false, reenters: false }));
export declare function stack(): string;

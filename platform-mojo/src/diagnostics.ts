import { attr, native } from "lang:attributes";
import { Fault as NativeFault, message as read, raw_fault, damaged as fatal, stack as trace } from "./diagnostics.mojo";

attr(native({ binds: NativeFault, category: "owner", release: "platform" }), {
    kind: native({ thread: "any", requires: "nothing", fails: false, reenters: false }),
    code: native({ thread: "any", requires: "nothing", fails: false, reenters: false }),
    name: native({ thread: "any", requires: "nothing", fails: false, reenters: false })
});
export declare class Fault {
    private constructor();
    kind(): uint32;
    code(): int32 | null;
    name(): string | null;
}

attr(native({ binds: raw_fault, thread: "any", requires: "nothing", fails: false, reenters: false }),
    { error: native({ escapes: "no" }) });
export declare function fault(error: Error): Fault | null;

attr(native({ binds: read, thread: "any", requires: "nothing", fails: false, reenters: false }),
    { error: native({ escapes: "no" }) });
export declare function message(error: Error): string;

attr(native({ runtime: "failure.claim", thread: "any", requires: "nothing", fails: false, reenters: false }),
    { error: native({ escapes: "no", writes: ["contents", "none"] }) });
export declare function claim(error: mut<Error>): boolean;

attr(native({ binds: fatal, thread: "any", requires: "nothing", fails: false, reenters: false }),
    { message: native({ escapes: "no" }) });
export declare function damaged(message: string): never;

attr(native({ binds: trace, thread: "program", requires: "nothing", fails: true, reenters: false }));
export declare function stack(): string;

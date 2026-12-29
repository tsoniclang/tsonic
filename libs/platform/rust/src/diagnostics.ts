import {
    Fault as NativeFault,
    fault as nativeFault,
    claim as nativeClaim,
    damaged as nativeDamaged,
    stack as nativeStack,
} from "./native/diagnostics.rs";
import { attr, native } from "lang:attributes";

attr(native({ binds: NativeFault, category: "owner", release: "platform" }), {
    kind: native({ receiver: { escapes: "no" }, thread: "any", requires: "nothing", fails: false, reenters: false }),
    code: native({ receiver: { escapes: "no" }, thread: "any", requires: "nothing", fails: false, reenters: false }),
    name: native({ receiver: { escapes: "no" }, thread: "any", requires: "nothing", fails: false, reenters: false }),
});
export declare class Fault {
    kind(): uint32;
    code(): int32 | null;
    name(): string | null;
}

attr(native({ binds: nativeFault, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    error: native({ escapes: "no" }),
});
export declare function fault(error: Error): Fault | null;

attr(native({ binds: nativeClaim, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    error: native({ escapes: "no", writes: ["contents", "none"] }),
});
export declare function claim(error: mut<Error>): boolean;

attr(native({ binds: nativeDamaged, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    message: native({ escapes: "no" }),
});
export declare function damaged(message: string): never;

attr(native({ binds: nativeStack, thread: "program", requires: "nothing", fails: true, reenters: false }));
export declare function stack(): string;

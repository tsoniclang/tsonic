import { attr, native } from "lang:attributes";
import {
    Fault as NativeFault,
    fault as nativeFault,
    damaged as fatal,
    stack as trace,
} from "./native/diagnostics.mojo";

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

attr(
    native({ runtime: "failure.host", thread: "any", requires: "nothing", fails: true, ends: false, reenters: false }),
    {
        kind: native({ escapes: "no" }),
        code: native({ escapes: "no" }),
        message: native({ escapes: "no" }),
        place: native({ escapes: "no" }),
    },
);
export declare function raise(kind: uint32 | null, code: int32 | string | null, message: string, place: string): never;

attr(native({ runtime: "failure.claim", thread: "any", requires: "nothing", fails: false, reenters: false }), {
    error: native({ escapes: "no", writes: ["contents", "none"] }),
});
export declare function claim(error: mut<Error>): boolean;

attr(native({ binds: fatal, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    message: native({ escapes: "no" }),
});
export declare function damaged(message: string): never;

attr(native({ binds: trace, thread: "program", requires: "nothing", fails: true, reenters: false }));
export declare function stack(): string;

import {
    apply as nativeApply,
    cancel as nativeCancel,
    log as nativeLog,
    Registry as nativeRegistry,
    submit as nativeSubmit,
} from "./edge.mojo";
import { attr, native } from "lang:attributes";
attr(native({ binds: nativeApply, fails: true, reenters: true, thread: "program", requires: "nothing" }), {
    f: native({ escapes: "no", calls: ["during"], accepts: "passes" }),
});
export declare function apply(f: (n: int32) => int32, n: int32): int32;
attr(native({ binds: nativeCancel, fails: true, reenters: true, thread: "program", requires: "nothing" }), {
    f: native({ keeps: true, calls: ["during"], accepts: "passes" }),
});
export declare function cancel(f: owned<() => void>): void;
attr(native({ binds: nativeLog, fails: false, reenters: false, thread: "program", requires: "nothing" }));
export declare function log(n: int32): void;
attr(native({ binds: nativeRegistry, category: "owner", release: "platform" }), {
    constructor: native({ fails: false, requires: "nothing", thread: "program" }),
});
export declare class Registry {
    constructor();
}
attr(native({ binds: nativeSubmit, fails: true, reenters: true, thread: "program", requires: "nothing" }), {
    registry: native({ escapes: "no" }),
    f: native({ keeps: true, calls: ["during"], accepts: "passes" }),
});
export declare function submit(registry: mut<Registry>, f: owned<() => void>): void;

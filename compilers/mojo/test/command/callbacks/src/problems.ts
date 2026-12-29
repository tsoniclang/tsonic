import {
    opaque as nativeOpaque,
    signal as nativeSignal,
    inspect as nativeInspect,
    forward as nativeForward,
    inspectMaybe as nativeInspectMaybe,
    forwardMaybe as nativeForwardMaybe,
} from "./problems.mojo";
import { attr, native } from "lang:attributes";
attr(native({ binds: nativeOpaque, fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function opaque(): void;
attr(native({ binds: nativeSignal, fails: true, reenters: true, thread: "program", requires: "nothing" }));
export declare function signal(): void;
attr(native({ binds: nativeInspect, fails: false, reenters: false, thread: "program", requires: "nothing" }), {
    failure: native({ escapes: "no" }),
});
export declare function inspect(failure: Error): void;
attr(native({ binds: nativeForward, fails: false, reenters: false, thread: "program", requires: "nothing" }));
export declare function forward(failure: owned<Error>): Error;
attr(native({ binds: nativeInspectMaybe, fails: false, reenters: false, thread: "program", requires: "nothing" }), {
    failure: native({ escapes: "no" }),
});
export declare function inspectMaybe(failure: Error | null): void;
attr(native({ binds: nativeForwardMaybe, fails: false, reenters: false, thread: "program", requires: "nothing" }));
export declare function forwardMaybe(failure: owned<Error | null>): Error | null;

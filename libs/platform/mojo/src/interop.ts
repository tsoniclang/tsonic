import { attr, native } from "lang:attributes";
import { Handle as NativeHandle } from "./native/interop.mojo";
import { ThreadBound } from "lang:capabilities";

// Each owner retains the same object. The last owner releases the host claim.
attr(native({ binds: NativeHandle, category: "owner", release: "platform" }), {
    clone: native({
        receiver: { escapes: "no" },
        thread: "program",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
});
export declare class Handle implements ThreadBound {
    clone(): Handle;
}

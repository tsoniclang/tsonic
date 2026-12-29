import { Handle as NativeHandle } from "./native/Interop.cs";
import { attr, native } from "lang:attributes";
import { ThreadBound } from "lang:capabilities";

// Each owner retains the same object. The last owner releases the host claim.
attr(native({ binds: NativeHandle, category: "owner", release: "platform" }), {
    clone: native({
        thread: "program",
        fails: false,
        reenters: false,
        requires: "nothing",
        receiver: { escapes: "no" },
    }),
});
export declare class Handle implements ThreadBound {
    clone(): Handle;
}

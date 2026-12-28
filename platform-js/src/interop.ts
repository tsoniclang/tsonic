import { Handle as HostHandle } from "./native/interop.js";
import { attr, native } from "lang:attributes";
import { ThreadBound } from "lang:capabilities";

// Each owner retains the same object. The last owner releases the host claim.
attr(native({ binds: HostHandle, category: "owner", release: "platform" }), {
    clone: native({ receiver: { escapes: "no" }, thread: "any", requires: "nothing", fails: true, reenters: false })
});
export declare class Handle implements ThreadBound {
    private constructor();
    clone(): Handle;
}

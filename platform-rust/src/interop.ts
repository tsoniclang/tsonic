import {
    Handle as NativeHandle
} from "./native/interop.rs";
import { attr, native } from "lang:attributes";
import { ThreadBound } from "lang:capabilities";

// Each owner retains the same object. The last owner releases the host claim.
attr(native({ binds: NativeHandle, category: "owner", release: "platform" }));
export declare class Handle implements ThreadBound {
    private constructor();
    clone(): Handle;
}

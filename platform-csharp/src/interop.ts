import { ThreadBound } from "lang:capabilities";

// Each owner retains the same object. The last owner releases the host claim.
export declare class Handle implements ThreadBound {
    private constructor();
    clone(): Handle;
}

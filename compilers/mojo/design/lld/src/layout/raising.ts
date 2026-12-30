/** [lld]
 * Owns: Linked native raising conventions.
 * Excludes: Deciding source failure or walking protected bodies.
 */

import { design } from "../../design.js";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import type { uint32 } from "@platform/core";
import type { ExternalId } from "@core/storage/key";

/** [lld] The actual provider can omit a raising clause. Invocation and Event remain authoritative for the caller. */
export class NativeCalls {
    /** [lld] Bits by selected external id, supplied by the native linker. */
    nonraising: Uint32Vector;
    /** [lld] By function and input: a job that the call transfers. Its thread has no caller to supply an executor. */
    transferred: PairIndex;
    constructor(count: uint32) {
        design();
    }
    /** [lld] Report whether this specific provider needs an exception translation boundary. */
    raises(id: ExternalId): boolean {
        design();
    }
    transfers(id: ExternalId, input: uint32): boolean {
        design();
    }
}

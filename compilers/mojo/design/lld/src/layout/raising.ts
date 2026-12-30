/** [lld]
 * Owns: Linked native raising conventions.
 * Excludes: Deciding source failure or walking protected bodies.
 */

import { design } from "../../design.js";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { uint32 } from "@platform/core";
import type { ExternalId } from "@core/storage/key";

/** [lld] The actual provider can omit a raising clause. Invocation and Event remain authoritative for the caller. */
export class NativeCalls {
    /** [lld] Bits by selected external id, supplied by the native linker. */
    nonraising: Uint32Vector;
    constructor(count: uint32) {
        design();
    }
    /** [lld] Report whether this specific provider needs an exception translation boundary. */
    raises(id: ExternalId): boolean {
        design();
    }
}

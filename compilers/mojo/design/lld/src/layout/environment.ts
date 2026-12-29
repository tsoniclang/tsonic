/** [lld]
 * Owns: Storage of closed environments from supplied captures.
 * Excludes: Walking producer operations or computing the suppliers of a job.
 */

import { design } from "../../design.js";
import type { ClosureId } from "@core/storage/key";
import type { mut, uint32 } from "@platform/core";
import type { Outside } from "@program/types/outside";
import type { Selection } from "@program/targets/control/select";
import type { SelectedBody, Invocation } from "@program/targets/control/bodies";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] Physical forms for selected callables. Shared owns their rights, retention and ends. */
export class Environments {
    /** [lld] Reserve names and representation choices from the selected type and signature facts. */
    constructor(selection: Selection) {
        design();
    }
    /** [lld] Capture homes follow the declaration order and explicit environment input. */
    capture(this: mut<Environments>, body: SelectedBody): void {
        design();
    }
    /** [lld] Read Invocation.suppliers at the retained input. Preserve separate invoke and uninvoked end executors. An unresolved set supplies no proof. */
    worker(this: mut<Environments>, call: Invocation, input: uint32): void {
        design();
    }
    /** [lld] Whether the selected callable needs a native end method. */
    needsEnd(id: ClosureId): boolean {
        design();
    }
    /** [lld] Whether this capture set needs stable independent storage. */
    block(closure: ClosureId): boolean {
        design();
    }
    /** [lld] Choose the concrete adapter for a selected boundary. */
    functionObject(type: TypeId, outside: Outside): boolean {
        design();
    }
    /** [lld] Return the native environment ownership convention for this closed type. */
    owned(type: TypeId): boolean {
        design();
    }
}

/** [lld]
 * Owns: Errors that leave a finalizer, waits that suspend it and returns that pass through it. A return, break or continue cannot leave a finalizer. A yield in a finalizer is refused by FINALLY02 unless it belongs to another function.
 * Excludes: The cleanup plans of the protected body.
 */

import { design } from "../../../design.js";
import type { Event as SharedEvent } from "@program/targets/control/events";
import { FinalizeAt } from "@program/targets/control/events";
import { type ImplicitlyCopyable, type borrow, type mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { StatementRef } from "@core/bodies/structure";

/** [lld] The published event of the fallthrough of the finalizer sequence. */
export function finalizerExit(page: Source, finalizer: StatementRef): borrow<SharedEvent, page> {
    design();
}

/** [lld] Run only the work that remains on the checked completion. The labelled block already owns the continuation. */
export function residual(frame: mut<Frame>, page: Source, event: SharedEvent): void {
    design();
}

/** [lld] Whether the groups at the end of a finalizer have different work and all of them arrive there. Their ends then stand in the arms of the routes. False where an error or a suspended await leaves on a way of its own. A return, break or continue cannot leave the finalizer. */
export function endsPerWay(page: Source, event: SharedEvent): boolean {
    design();
}

export class FinalizedReturn implements ImplicitlyCopyable {
    readonly site: StatementRef;
    readonly entry: FinalizeAt;

    constructor(site: StatementRef, entry: FinalizeAt) {
        design();
    }
}

export function throughFinalizer(
    frame: Frame,
    page: Source,
    body: StatementRef,
    finalizer: StatementRef,
): FinalizedReturn | null {
    design();
}

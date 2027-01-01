/** [lld]
 * Owns: The slots, places, constants and arrows that the kept operations of a body name
 * Keep the selected destination of each retained store or update,
 * including its root and selectors even in the absence of a write.
 * Excludes: Deciding what is kept
 */

import type { borrow } from "../../platform/core.js";
import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { type Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import type { Constant } from "../../core/storage/constant.js";
import { ClosureKey } from "../../core/storage/key.js";
import type { Kept } from "./kept.js";
import { Retained } from "./retained.js";

export class Uses {
    /** [lld] The same selection feeds storage marking, closure discovery and the subsequent rewrite in tidy. */
    retained(): borrow<Retained, this> {
        design();
    }
    slots: Uint32Vector;
    steps: Uint32Vector;
    members: Uint32Vector;
    places: Uint32Vector;
    taken: Uint32Vector;
    captures: Uint32Vector;
    elements: Uint32Vector;
    scopes: Uint32Vector;
    loops: Uint32Vector;
    constants: IdList<Constant>;
    closures: IdList<ClosureKey>;

    /**
     * [lld] Count kept proof uses first. Each retained slot retains its unique local and proof scope.
     * Add the surviving typed uses, their slots and enclosing scopes,
     * including generated receivers and handler bindings. Mark literals and function values even without a proof
     * operation. Include switch label constants for just the retained equality keys, separately
     * from an optional guard. A reference in a skipped subtree must never reserve a closure, a constant or storage.
     */
    constructor(body: Body, kept: Kept) {
        design();
    }
}

/** [lld] The body tree and all stored slot and step positions survive unchanged. */
export function keepsPositions(uses: Uses): boolean {
    design();
}

/** [lld] A fast return requires unchanged structure as well as dense proof rows. It can only move the same body. */
export function complete(uses: Uses): boolean {
    design();
}

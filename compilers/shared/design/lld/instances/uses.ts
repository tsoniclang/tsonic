/** [lld]
 * Owns: The slots, places, constants and arrows that the kept operations of a body name
 * Excludes: Deciding what is kept
 */

import { design } from "../design.js";
import { IdList } from "../base/identity/list.js";
import { type Uint32Vector } from "../base/identity/uint32-vector.js";
import type { Body } from "../core/bodies/body.js";
import type { Constant } from "../core/storage/constant.js";
import { ClosureKey } from "../core/storage/key.js";
import type { Kept } from "./kept.js";

export class Uses {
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

    constructor(body: Body, kept: Kept) {
        design();
    }
}

export function complete(uses: Uses): boolean {
    design();
}

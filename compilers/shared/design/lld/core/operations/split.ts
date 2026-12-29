/** [lld]
 * Owns: the operation `Split`
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { Operand } from "../storage/place.js";
import type { SlotId } from "../storage/slot.js";

export class Split implements ImplicitlyCopyable {
    readonly first: SlotId;
    readonly second: SlotId;
    readonly source: SlotId;
    readonly at: Operand;
    readonly fails: boolean;

    constructor(first: SlotId, second: SlotId, source: SlotId, at: Operand, fails: boolean) {
        design();
    }
}

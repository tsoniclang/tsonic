/** [lld]
 * Intern text exactly and extend each prefix with one word. Zero starts a sequence.
 * Tag each operation before adding its distinguishing operands, including selection
 * and policy. A key names a sequence only within the containing type table.
 */
import { design } from "../../design.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type CalculationOp } from "../rows/type-rows.js";

export class TypeKeys {
    constructor() {
        design();
    }

    // Zero starts a sequence. Its first word distinguishes the operation forms.
    word(this: mut<TypeKeys>, prior: uint32, item: uint32): uint32 {
        design();
    }

    textKey(this: mut<TypeKeys>, text: string): uint32 {
        design();
    }

    operationKey(this: mut<TypeKeys>, op: CalculationOp): uint32 {
        design();
    }
}

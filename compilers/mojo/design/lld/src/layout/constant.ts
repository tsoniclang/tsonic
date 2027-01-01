/** [lld] Seed storage facts from the selected definition bits. Do not reinterpret other demand subjects as definitions. Propagate through the existing place graph. */
import type { Uint32Vector } from "@base/identity/uint32-vector";
/** [lld]
 * Owns: Keep scalar constants in registers only for address-independent reads.
 * Excludes: Recomputing the selected set or traversing a proof body.
 */

import { design } from "../../design.js";
import type { Graph } from "@base/order/graph";
import { type ConstantId } from "@core/storage/constant";
import { type ImplicitlyCopyable } from "@platform/core";
import type { Selection } from "@program/targets/publication/select";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Boxes } from "./box.js";

export const identityModule = "tsonic_constants";
export const identityName = "programkey";

class ConstantHome implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: ConstantHome): boolean {
        design();
    }
}

export type { ConstantHome };

export const homeInline = new ConstantHome("inline");
export const homeStatic = new ConstantHome("static");
export const homeKept = new ConstantHome("kept");

export class Bits {
    /** [lld] Classify native bit layout from the selected types. For a text constant read Selection.constantLoanEscapes on its module constant ID. Keep the value if any of its owning module constants needs a lasting address. Never walk loan edges here. */
    constructor(program: Program, selection: Selection, places: Graph, boxes: Boxes, definitions: Uint32Vector) {
        design();
    }

    whole(type: TypeId): boolean {
        design();
    }

    has(type: TypeId): boolean {
        design();
    }

    home(program: Program, id: ConstantId): ConstantHome {
        design();
    }
}

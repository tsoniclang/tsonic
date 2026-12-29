/** [lld]
 * Owns: Keep scalar constants in registers only for address-independent reads.
 * Excludes: Recomputing the selected set or traversing a proof body.
 */

import { design } from "../../design.js";
import type { Graph } from "@base/order/graph";
import { type ConstantId } from "@core/storage/constant";
import { type ImplicitlyCopyable, type uint32 } from "@platform/core";
import type { Selection } from "@program/targets/control/select";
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
    constructor(program: Program, selection: Selection, places: Graph, boxes: Boxes) {
        design();
    }

    confined(node: uint32): boolean {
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

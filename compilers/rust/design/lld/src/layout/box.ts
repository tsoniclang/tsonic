/** [lld]
 * Owns: Types that contain themselves, and which arm of a union is in a block.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import type { Selection } from "@program/targets/publication/select";
import type { TypeContents } from "@program/types/type-contents";
import { Graph } from "@base/order/graph";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

export function placesOf(program: Program, contents: TypeContents): Graph {
    design();
}

export class Boxes {
    constructor(places: Graph) {
        design();
    }

    has(arm: TypeId): boolean {
        design();
    }
}

/** [lld] Classify a selected numeric packed array as bitwise when its source
 * permits copying. Keep ordinary provider types on the native clone path. */
export function needsClone(program: Program, selection: Selection, places: Graph, boxes: Boxes): Uint32Vector {
    design();
}

import { design } from "../../design.js";
import { Graph } from "@base/order/graph";
import { type uint32 } from "@platform/core";
import type { TypeContents } from "@program/types/type-contents";
import type { TypeId } from "@types/rows/type-rows";

export function placesOf(count: uint32, contents: TypeContents): Graph {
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

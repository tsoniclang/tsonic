import { design } from "../../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Shapes } from "../../layout/size.js";
import type { Tree } from "../../tree/tree.js";

export function optionalName(shapes: Shapes, type: TypeId): string {
    design();
}

export function selectNullable(tree: mut<Tree>, separate: Set<uint32>): void {
    design();
}

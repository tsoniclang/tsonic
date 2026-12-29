import { design } from "../../design.js";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Tree } from "../tree/tree.js";

export function needsAddress(program: Program, bodies: BodyList, tree: Tree, type: TypeId, field: uint32): boolean {
    design();
}

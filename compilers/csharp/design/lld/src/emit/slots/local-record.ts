import { design } from "../../../design.js";
import type { Graph } from "@base/order/graph";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import type { Program } from "@program/rows/program";
import type { Struct } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";

export function recordCandidates(program: Program, tree: Tree, types: Struct[]): Set<string> {
    design();
}

export function connectRecords(
    tree: Tree,
    names: Set<string>,
    starts: uint32[],
    edges: mut<Graph>,
): Map<string, uint32> {
    design();
}

export function localRecords(
    tree: mut<Tree>,
    types: mut<Struct[]>,
    products: Map<string, uint32>,
    held: Uint32Vector,
): void {
    design();
}

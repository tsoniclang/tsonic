/** [lld]
 * Owns: Scope of a borrowed place.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import { type mut, type uint32 } from "@platform/core";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import type { Run } from "../tree/run.js";
import type { Writer } from "./writer.js";
import { type Expression } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";

export function readReference(out: mut<Writer>, tree: Tree, id: Id<Expression>): boolean {
    design();
}

export function groupElements(out: mut<Writer>, tree: Tree, run: Run<Expression>): Uint32Vector | null {
    design();
}

export function groupedElement(
    out: mut<Writer>,
    tree: Tree,
    run: Run<Expression>,
    groups: Uint32Vector,
    i: uint32,
): void {
    design();
}

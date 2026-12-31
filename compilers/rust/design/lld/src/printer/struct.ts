/** [lld]
 * Owns: Structs, traits and their impl blocks.
 * Declare the parameters of an applied struct at the definition.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import { type mut } from "@platform/core";
import { type SliceView, type Struct, type ThreadImplementation, type Trait } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

export function structure(out: mut<Writer>, tree: Tree, row: Struct): void {
    design();
}

export function trait(out: mut<Writer>, tree: Tree, row: Trait): void {
    design();
}

export function sliceView(out: mut<Writer>, tree: Tree, row: SliceView): void {
    design();
}

export function threadImplementation(out: mut<Writer>, tree: Tree, row: ThreadImplementation): void {
    design();
}

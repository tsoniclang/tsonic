/** [lld]
 * Owns: Binding patterns for records and sequences.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import type { Attempt } from "../tree/statement.js";
import type { Id } from "@base/identity/id";
import { type Expression } from "../tree/expression.js";
import { type mut } from "@platform/core";
import type { Binding } from "../tree/binding.js";
import type { Assign, Evaluate, Decompose, Grow, Store } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { Storage, Destroy, Initialize, type Installed, type Hold } from "../tree/statement.js";
import type { Writer } from "./writer.js";

export function decompose(out: mut<Writer>, tree: Tree, row: Decompose): void {
    design();
}

export function setFlag(out: mut<Writer>, tree: Tree, row: Assign): void {
    design();
}

export function hold(out: mut<Writer>, tree: Tree, row: Hold): void {
    design();
}

export function initialize(out: mut<Writer>, tree: Tree, row: Storage | Destroy | Initialize): void {
    design();
}

export function install(out: mut<Writer>, tree: Tree, row: Installed): void {
    design();
}

export function unreadStore(out: mut<Writer>, tree: Tree, name: Id<Binding>, place: Id<Expression> | null): boolean {
    design();
}

export function store(out: mut<Writer>, tree: Tree, row: Store): void {
    design();
}

export function grow(out: mut<Writer>, tree: Tree, row: Grow): void {
    design();
}

export function evaluate(out: mut<Writer>, tree: Tree, row: Evaluate): void {
    design();
}

export function testedPattern(out: mut<Writer>, tree: Tree, id: Id<Expression>): boolean {
    design();
}

export function collecting(out: mut<Writer>, tree: Tree, row: Attempt): void {
    design();
}

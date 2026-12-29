/** [lld]
 * Owns: Closed runtime operation expression.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import { type mut } from "@platform/core";
import type { AtomicMethod, RuntimeOperation } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";

import type { Writer } from "./writer.js";

export function runtimeExpression(out: mut<Writer>, tree: Tree, row: RuntimeOperation): void {
    design();
}

export function atomicEnd(out: mut<Writer>, row: AtomicMethod): void {
    design();
}

export function addressStart(out: mut<Writer>, name: string): void {
    design();
}

export function addressEnd(out: mut<Writer>, name: string): void {
    design();
}

/** [lld]
 * Owns: Print validated Rust attributes and escaped text.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { Mark } from "../tree/attribute.js";
import type { Run } from "../tree/run.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

export function attributes(out: mut<Writer>, tree: Tree, rows: Run<Mark> | null, field: uint32 | null): string | null {
    design();
}

export function exportName(out: mut<Writer>, symbol: string): void {
    design();
}

/** [lld] Emit one source comment line at a time, preserving its position outside attributes and executable code. */
export function comments(out: mut<Writer>, tree: Tree, lines: Run<string> | null): void {
    design();
}

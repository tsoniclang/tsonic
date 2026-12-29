/** [lld]
 * Owns: Native calls, type arguments and native iterator steps.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import type { mut } from "@platform/core";
import type { Converted, Foreign, NativeResult } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

export function nativePath(out: mut<Writer>, tree: Tree, row: Foreign): void {
    design();
}

export function acknowledgedCall(out: mut<Writer>, tree: Tree, row: Foreign): void {
    design();
}

export function ioConstructor(out: mut<Writer>): void {
    design();
}

export function nativeError(out: mut<Writer>, row: NativeResult): void {
    design();
}

/** [lld] Start the single native Cursor conversion for an admitted iterator or iterator-result. */
export function iteratorStart(out: mut<Writer>, row: Converted): boolean {
    design();
}

/** [lld] Convert one item while the native guard and selected loans are live. */
export function iteratorStep(out: mut<Writer>, row: Converted, name: string): void {
    design();
}

/** [lld] Finish cursor construction with the selected close. */
export function iteratorEnd(out: mut<Writer>, row: Converted): void {
    design();
}

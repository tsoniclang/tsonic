/** [lld]
 * Owns: Types.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import { type Captured, type FunctionValue, TaskStart } from "../tree/expression.js";
import type { ArrowForm, Parameter, Type } from "../tree/type.js";
import type { Arrow } from "../tree/item.js";

import { type mut, type uint32 } from "@platform/core";
import type { Tree } from "../tree/tree.js";

import type { Writer } from "./writer.js";

export function parameter(out: mut<Writer>, tree: Tree, row: Parameter): void {
    design();
}

export function printType(out: mut<Writer>, tree: Tree, type: Type): void {
    design();
}

/** [lld] Print the selected type. Synchronous producer results always have the one Sequence interface. No alternate concrete producer return path. */
export function renderType(out: mut<Writer>, tree: Tree, type: Type, bound: boolean): void {
    design();
}

export function beginInvocation(out: mut<Writer>, form: ArrowForm | null): void {
    design();
}

export function arrowType(out: mut<Writer>, tree: Tree, row: Arrow): void {
    design();
}

export function functionItem(out: mut<Writer>, row: FunctionValue): void {
    design();
}

export function jobEnd(out: mut<Writer>, row: FunctionValue, capture: Captured | null): void {
    design();
}

export function published(tree: Tree, name: string): string {
    design();
}

export function beginTask(out: mut<Writer>, completion: boolean): void {
    design();
}

export function openCall(out: mut<Writer>, effect: boolean | TaskStart): void {
    design();
}

export function closeCall(out: mut<Writer>, effect: boolean | TaskStart): void {
    design();
}

export function releaseArgument(out: mut<Writer>, release: uint32): void {
    design();
}

export function taskResult(out: mut<Writer>, release: uint32, local: boolean): void {
    design();
}

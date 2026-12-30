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

/** [lld] The spelling of one name: 'a to 'd, then 'l5 and so on. */
export function lifetimeName(number: uint32): string {
    design();
}

/** [lld] The names from 'a on, one for each lifetime that a struct declares. */
export function declaredLifetimes(count: uint32): string {
    design();
}

/** [lld] The arguments of a named type: one spelling for each of its lifetimes, empty without a lifetime. */
export function lifetimeArguments(count: uint32, spelling: string): string {
    design();
}

/** [lld] The lifetimes that a function with this result declares. */
export function lifetimes(result: Type): string {
    design();
}

/** [lld] The list of lifetimes after the name of a function, empty where its result holds no loan. Used by module, struct and here. */
export function generics(result: Type): string {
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

export function closeCall(out: mut<Writer>, effect: boolean | TaskStart, executor: string | null): void {
    design();
}

/** [lld] The function that ends the result of a started task, as the last argument of started. The task owns it, so a result that
 * needs an executor takes a clone. The name of that executor is null inside of a routine, which knows its own. Called by
 * module for exported tasks, with the last input of the wrapper, and by code for a launch. */
export function taskResult(out: mut<Writer>, release: uint32, executor: string | null): void {
    design();
}

/** [lld] The same for a result that stays inside of the waiting frame. The function borrows the executor of that frame. Called by
 * frame for a contained task and by statement for a yielded value. */
export function heldResult(out: mut<Writer>, release: uint32): void {
    design();
}

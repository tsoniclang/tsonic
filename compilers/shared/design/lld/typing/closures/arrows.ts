/** [lld]
 * Owns: The signature of an arrow from its written parts and its context, and the arm of a union that supplies the
 *   context
 * Excludes: The body, the choice between overloads
 */

import { design } from "../../design.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { ParameterList, PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { Context, Expectation, Output } from "../context/context.js";

export class ResultMissing implements ImplicitlyCopyable {
    constructor() {}
}

export type Signature = TypeId | NodeId | ResultMissing | null;

export class WrittenPart implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly access: PassingMode;

    constructor(type: TypeId, access: PassingMode) {
        design();
    }
}

export function written(context: Context, node: NodeId, position: uint32): WrittenPart | null {
    design();
}

export function resolveWritten(context: mut<Context>, node: NodeId, reports: mut<Reports>): boolean {
    design();
}

export function complete(context: Context, node: NodeId): boolean {
    design();
}

export function parameterCount(context: Context, node: NodeId): uint32 {
    design();
}

export class BodyCheck {
    readonly inputs: ParameterList;
    readonly output: Output;
    readonly whole: boolean;

    constructor(inputs: owned<ParameterList>, output: Output, whole: boolean) {
        design();
    }

    static signature(context: Context, node: NodeId, type: TypeId): BodyCheck {
        design();
    }

    static written(context: Context, node: NodeId): BodyCheck {
        design();
    }
}

export function waits(context: Context, node: NodeId): boolean {
    design();
}

export function leftOut(context: Context, node: NodeId, type: TypeId): uint32 | null {
    design();
}

export function hasLonger(context: Context, node: NodeId, type: TypeId): boolean {
    design();
}

export function longerArm(
    context: mut<Context>,
    node: NodeId,
    union: TypeId,
    other: TypeId,
    reports: mut<Reports>,
): Signature {
    design();
}

export function signature(
    context: mut<Context>,
    node: NodeId,
    expected: Expectation,
    reports: mut<Reports>,
): Signature {
    design();
}

/** [lld]
 * Owns: Body diagnostic details and related sites, and the written form of a type in them
 * Excludes: Sorting
 */

import { design } from "../../design.js";
import { type Code, Difference, type Expected, Term } from "../../diagnostics/detail.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Types } from "../../types/formation/formation.js";
import { type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, type TypedExpression } from "../rows/expressions.js";

export const absent = "The value can be null. Test it with === null first, or say with ?? what counts instead.";

export function term(context: Context, type: TypeId): Term {
    design();
}

export function faulty(context: Context, rows: mut<TypedRows>, node: NodeId): ExpressionId {
    design();
}

export function invalidOperand(
    context: Context,
    operand: TypedExpression,
    expected: Expected,
    related: NodeId | null,
    reports: mut<Reports>,
): null {
    design();
}

export function operandMismatch(
    context: Context,
    site: NodeId,
    type: TypeId,
    expected: Expected,
    related: NodeId | null,
): Finding {
    design();
}

export class Destination implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly storage: PassingMode;

    private constructor(
        type: TypeId,
        related: NodeId | null,
        code: Code<Difference>,
        gathered: boolean,
        storage: PassingMode,
    ) {
        design();
    }

    static value(type: TypeId, related: NodeId | null): Destination {
        design();
    }

    passing(access: PassingMode): Destination {
        design();
    }

    static field(type: TypeId, storage: PassingMode): Destination {
        design();
    }

    static parameter(type: TypeId, site: NodeId): Destination {
        design();
    }

    static builtIn(type: TypeId): Destination {
        design();
    }

    element(types: Types): Destination {
        design();
    }

    rejectLiteral(context: Context, node: NodeId, floating: boolean, reports: mut<Reports>): void {
        design();
    }

    fits(context: mut<Context>, rows: TypedRows, node: NodeId, value: TypedExpression, reports: mut<Reports>): boolean {
        design();
    }

    reject(context: Context, node: NodeId, type: TypeId, reports: mut<Reports>): void {
        design();
    }
}

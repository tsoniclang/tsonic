/** [lld]
 * After recording each closed unary or binary calculation check Known.overflow on that
 * expression. Report at its operation with the selected type, before folding a parent or
 * discarding an arm. Keep the finding inside its typing attempt. A dependent calculation
 * remains open until selection. Do not evaluate a skipped arm to discover its operands.
 * Owns: Complete a typed expression from its checked children
 * Excludes: Traversal of syntax
 * For an open operand require a proved slot with one usable signature. For a direct operation use the
 * identical ordered family and primitive selection. Consult a finite scalar projection only for
 * checking the operation on every admitted alternative. Retain the selected numeric policy when
 * forming a static term.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type Binary, type Unary } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { SelectedOperation } from "../../types/builtins/open-numbers.js";
import type { TypedRows } from "../rows/body.js";
import { receiver } from "../inputs/construction.js";
import { type Context, type Expectation } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";

/** [lld]
 * Complete one selected operation for operator syntax or a wrapping intrinsic. Keep
 * dependent operands open. For a closed result report overflow at the operation.
 */
export class NumericResult implements ImplicitlyCopyable {
    constructor(
        node: NodeId,
        operation: SelectedOperation,
        left: ExpressionId,
        right: ExpressionId | null,
        fails: boolean,
    ) {
        design();
    }

    record(context: Context, rows: mut<TypedRows>, reports: mut<Reports>): ExpressionId {
        design();
    }
}

export class Request implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly expected: Expectation;
    readonly waits: boolean;
    changing: boolean;

    constructor(node: NodeId, expected: Expectation, waits: boolean) {
        design();
    }

    static destination(node: NodeId): Request {
        design();
    }

    receiver(node: NodeId): Request {
        design();
    }

    child(node: NodeId, expected: Expectation): Request {
        design();
    }

    arm(node: NodeId, expected: Expectation): Request {
        design();
    }

    number(context: Context, rows: mut<TypedRows>, reports: mut<Reports>, conversion: boolean): ExpressionId {
        design();
    }

    leaf(context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): ExpressionId {
        design();
    }

    unary(
        context: Context,
        rows: mut<TypedRows>,
        data: Unary,
        input: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId {
        design();
    }
}

export class Operands implements ImplicitlyCopyable {
    readonly left: ExpressionId;
    readonly right: ExpressionId;

    constructor(left: ExpressionId, right: ExpressionId) {
        design();
    }

    compared(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        equal: boolean,
        reports: mut<Reports>,
    ): ExpressionId {
        design();
    }

    binary(
        context: mut<Context>,
        rows: mut<TypedRows>,
        request: Request,
        data: Binary,
        reports: mut<Reports>,
    ): ExpressionId {
        design();
    }

    choice(
        context: mut<Context>,
        rows: mut<TypedRows>,
        request: Request,
        test: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId {
        design();
    }
}

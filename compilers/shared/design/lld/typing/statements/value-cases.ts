/** [lld]
 * Owns: the value of a case, SWITCH05, values that stand twice, the local for the operand
 * Excludes: members of a union
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type Switch } from "../../syntax/nodes/statement.js";
import { OpenNumber } from "../../types/builtins/open-numbers.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import type { Steps } from "../patterns/steps.js";

type CaseValue = Scalar | string | OpenNumber;

export function comparable(context: Context, type: TypeId): boolean {
    design();
}

export function onlyValues(context: Context, node: NodeId, data: Switch): boolean {
    design();
}

export function held(
    context: mut<Context>,
    rows: mut<TypedRows>,
    steps: mut<Steps>,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId | null {
    design();
}

export class ValueCase implements ImplicitlyCopyable {
    readonly site: Span;
    readonly test: ExpressionId;
    readonly value: CaseValue | null;

    private constructor(site: Span, test: ExpressionId, value: CaseValue | null) {
        design();
    }

    static check(
        context: mut<Context>,
        rows: mut<TypedRows>,
        label: NodeId,
        subject: ExpressionId,
        reports: mut<Reports>,
    ): ValueCase | null {
        design();
    }

    never(): boolean {
        design();
    }

    repeats(other: ValueCase): boolean {
        design();
    }
}

export class CaseValues {
    constructor() {
        design();
    }

    earlier(this: mut<CaseValues>, found: ValueCase): Span | null {
        design();
    }
}

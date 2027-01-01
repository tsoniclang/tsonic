/** [lld]
 * Owns: the fields that `...` gives to a literal, and which of them are replaced
 * Excludes: the literal itself
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type owned } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { RecordLiteral } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, RecordPart, type TypedExpression } from "../rows/expressions.js";

export class GivenField implements ImplicitlyCopyable {
    readonly name: string | null;
    readonly type: TypeId;

    constructor(name: owned<string | null>, type: TypeId) {
        design();
    }
}

export function hasSources(syntax: Syntax, node: NodeId, data: RecordLiteral): boolean {
    design();
}

export function givenFields(
    context: mut<Context>,
    source: TypedExpression,
    reports: mut<Reports>,
): List<GivenField> | null {
    design();
}

export class Given {
    readonly fields: List<GivenField>;
    readonly replaced: List<boolean>;

    constructor(fields: owned<List<GivenField>>, replaced: owned<List<boolean>>) {
        design();
    }
}

export class SourcePart {
    constructor(source: ExpressionId, record: TypeId) {
        design();
    }

    finish(
        this: mut<SourcePart>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        given: Given,
        reports: mut<Reports>,
    ): RecordPart | null {
        design();
    }
}

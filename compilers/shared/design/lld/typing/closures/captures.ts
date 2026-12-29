/** [lld]
 * Owns: The places that a body needs from outside, with the access to each
 * Excludes: Whether the outer body may give that access
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import { BodyCheck, ResultMissing, type Signature, signature } from "./arrows.js";
import { type TypedBody, type TypedRows } from "../rows/body.js";
import { Context, type Expectation } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { BodyFit, BodyType } from "../context/trials.js";

export class ArrowSite implements ImplicitlyCopyable {
    readonly arrow: NodeId;
    readonly node: NodeId;
    readonly moving: boolean;

    constructor(arrow: NodeId, node: NodeId, moving: boolean) {
        design();
    }

    given(context: mut<Context>, rows: mut<TypedRows>, wanted: BodyCheck, reports: mut<Reports>): BodyType | null {
        design();
    }

    tried(context: mut<Context>, rows: mut<TypedRows>, type: TypeId, reports: mut<Reports>): BodyFit {
        design();
    }

    signature(context: mut<Context>, rows: mut<TypedRows>, expected: Expectation, reports: mut<Reports>): Signature {
        design();
    }

    expect(
        context: mut<Context>,
        rows: mut<TypedRows>,
        expected: Expectation,
        reports: mut<Reports>,
    ): TypeId | ResultMissing | null {
        design();
    }

    checked(
        context: mut<Context>,
        rows: TypedRows,
        own: TypeId | ResultMissing,
        reports: mut<Reports>,
    ): TypedBody | null {
        design();
    }

    typeOf(context: mut<Context>, own: TypeId | ResultMissing, body: TypedBody, reports: mut<Reports>): TypeId | null {
        design();
    }

    check(context: mut<Context>, rows: mut<TypedRows>, expected: Expectation, reports: mut<Reports>): ExpressionId {
        design();
    }
}

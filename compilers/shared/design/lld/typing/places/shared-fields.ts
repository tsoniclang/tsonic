/** [lld]
 * Owns: `has`, the fact of a shape, and a field that all remaining members have
 * Excludes: which fields a type has
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Partition, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, ShapeTest } from "../rows/expressions.js";

export class Asked implements ImplicitlyCopyable {
    readonly annotation: NodeId;
    readonly shape: TypeId;

    constructor(annotation: NodeId, shape: TypeId) {
        design();
    }
}

export class Shaped implements ImplicitlyCopyable {
    readonly split: Partition;
    readonly test: ShapeTest;

    constructor(split: Partition, test: ShapeTest) {
        design();
    }
}

export function shapeTest(
    context: mut<Context>,
    rows: mut<TypedRows>,
    subject: ExpressionId,
    asked: Asked,
    reports: mut<Reports>,
): Shaped | null {
    design();
}

export function hasMember(
    context: mut<Context>,
    type: TypeId,
    shape: TypeId,
    site: Span,
    reports: mut<Reports>,
): boolean {
    design();
}

export class WrittenField implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly name: NodeId;

    constructor(node: NodeId, name: NodeId) {
        design();
    }
}

export function sharedField(
    context: mut<Context>,
    rows: mut<TypedRows>,
    written: WrittenField,
    base: ExpressionId,
    reports: mut<Reports>,
): ExpressionId | null {
    design();
}

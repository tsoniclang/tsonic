/** [lld]
 * Owns: which part goes to which name or place, with defaults and rest
 * Excludes: writing to a place
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Local as Written } from "../../syntax/nodes/statement.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { type LocalId } from "../rows/locals.js";
import { Facing, Steps, type Taker } from "./steps.js";
import { type Sequence } from "../rows/statements.js";

export class Whole implements ImplicitlyCopyable {
    readonly local: LocalId;
    readonly node: NodeId;

    constructor(local: LocalId, node: NodeId) {
        design();
    }
}

export class Given implements ImplicitlyCopyable {
    readonly pattern: NodeId;
    readonly source: NodeId;
    readonly annotation: NodeId | null;
    readonly required: TypeId | null;

    constructor(pattern: NodeId, source: NodeId, annotation: NodeId | null, required: TypeId | null) {
        design();
    }
}

export class Naming {
    steps: Steps;
    destinations: List<Facing>;

    constructor(rows: TypedRows, taker: Taker) {
        design();
    }

    declared(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        given: Given,
        reports: mut<Reports>,
    ): void {
        design();
    }

    apart(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        given: Given,
        id: ExpressionId,
        reports: mut<Reports>,
    ): void {
        design();
    }

    halved(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        given: Given,
        call: NodeId,
        reports: mut<Reports>,
    ): void {
        design();
    }

    divide(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        pattern: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): void {
        design();
    }

    close(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        pattern: NodeId,
        reports: Reports,
    ): Sequence | null {
        design();
    }
}

export class Divided implements ImplicitlyCopyable {
    readonly group: Sequence;
    readonly value: ExpressionId;

    constructor(group: Sequence, value: ExpressionId) {
        design();
    }
}

export function parted(
    context: mut<Context>,
    rows: mut<TypedRows>,
    pattern: NodeId,
    whole: Whole,
    reports: mut<Reports>,
): Sequence | null {
    design();
}

export function named(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    data: Written,
    reports: mut<Reports>,
): Sequence | null {
    design();
}

export function record(
    context: mut<Context>,
    rows: mut<TypedRows>,
    given: Given,
    reports: mut<Reports>,
): Divided | null {
    design();
}

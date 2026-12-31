/** [lld]
 * Owns: the statements of a pattern, the values that are kept between them, and the two sides of a list literal
 * Excludes: parts
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type owned, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Parts } from "../../syntax/nodes/parts.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { type LocalId } from "../rows/locals.js";
import { type Action, type TypedStatement } from "../rows/statements.js";

export function partsAt(context: Context, pattern: NodeId): Parts {
    design();
}

export function itemAt(context: Context, pattern: NodeId, position: uint32): NodeId {
    design();
}

export function taken(rows: mut<TypedRows>, node: NodeId, local: LocalId): ExpressionId {
    design();
}

export class Taker implements ImplicitlyCopyable {
    readonly mutable: boolean;
    readonly owning: boolean;
    readonly writes: boolean;

    constructor(mutable: boolean, owning: boolean, writes: boolean) {
        this.mutable = mutable;
        this.owning = owning;
        this.writes = writes;
    }
}

export const constantNames = new Taker(false, false, false);
export const variableNames = new Taker(true, true, false);
export const moduleNames = new Taker(false, true, false);
export const writtenPlaces = new Taker(true, true, true);

export class Facing implements ImplicitlyCopyable {
    readonly target: NodeId;
    readonly value: ExpressionId;

    constructor(target: NodeId, value: ExpressionId) {
        design();
    }
}

export class Steps {
    statements: IdList<TypedStatement>;
    facings: List<Facing>;
    readonly taker: Taker;
    sound: boolean;

    constructor(rows: TypedRows, taker: Taker) {
        design();
    }

    refuse(this: mut<Steps>, context: Context, code: DiagnosticCode, node: NodeId, reports: mut<Reports>): void {
        design();
    }

    add(
        this: mut<Steps>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        action: owned<Action>,
        reports: mut<Reports>,
    ): void {
        design();
    }

    hold(
        this: mut<Steps>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        id: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        design();
    }

    opposite(
        this: mut<Steps>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        pattern: NodeId,
        source: NodeId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    store(
        this: mut<Steps>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        id: ExpressionId,
        copied: boolean,
        reports: mut<Reports>,
    ): ExpressionId | null {
        design();
    }
}

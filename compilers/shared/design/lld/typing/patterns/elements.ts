/** [lld]
 * Owns: the elements that a pattern takes by position, from a place and from a new value
 * Excludes: names, defaults
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { Coalesce } from "../choices/coalesce.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { type LocalId } from "../rows/locals.js";
import { Expecting, UnpackingList } from "../rows/statements.js";

export class PlacePart implements ImplicitlyCopyable {
    constructor(node: NodeId, position: uint32) {
        design();
    }

    reach(context: Context, rows: TypedRows, base: ExpressionId, reports: mut<Reports>): Expecting | boolean {
        design();
    }

    select(
        context: mut<Context>,
        rows: mut<TypedRows>,
        base: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | Coalesce | null {
        design();
    }
}

export class Elements implements ImplicitlyCopyable {
    readonly action: UnpackingList;

    private constructor(action: UnpackingList, type: TypeId, extent: TypeId | null) {
        design();
    }

    static open(
        context: mut<Context>,
        rows: mut<TypedRows>,
        pattern: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): Elements | null {
        design();
    }

    expected(rows: TypedRows, position: uint32, gap: boolean): Expecting | null {
        design();
    }

    count(): LocalId {
        design();
    }
    named(position: uint32): LocalId {
        design();
    }
    rest(): LocalId {
        design();
    }

    element(context: Context, rows: mut<TypedRows>, node: NodeId, slot: LocalId): ExpressionId {
        design();
    }

    choice(context: Context, rows: mut<TypedRows>, node: NodeId, slot: LocalId, position: uint32): Coalesce {
        design();
    }
}

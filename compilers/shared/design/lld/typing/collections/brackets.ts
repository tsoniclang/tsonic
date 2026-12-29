/** [lld]
 * Owns: An array literal that waits: its elements, what they say about a type parameter, whether they fit a parameter,
 *   and their grades
 * Excludes: Making the array
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type NumericDomain } from "../../names/declarations/standard.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, type TypedExpression } from "../rows/expressions.js";
import type { Inference } from "../inference/inference.js";

class Part implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly depth: uint32;
    readonly count: uint32 | null;
    readonly domain: NumericDomain | null;
    readonly several: boolean;

    constructor(node: NodeId, depth: uint32, count: uint32 | null, domain: NumericDomain | null, several: boolean) {
        design();
    }

    waits(): boolean {
        design();
    }
}

export class Brackets {
    sound: boolean;

    constructor() {
        design();
    }

    add(this: mut<Brackets>, part: Part): void {
        design();
    }

    node(position: uint32): NodeId {
        design();
    }

    next(from: uint32): uint32 | null {
        design();
    }

    expected(position: uint32): TypeId | null {
        design();
    }

    source(position: uint32): boolean {
        design();
    }

    give(this: mut<Brackets>, context: Context, rows: TypedRows, position: uint32, id: ExpressionId): void {
        design();
    }

    take(this: mut<Brackets>, context: Context, rows: TypedRows, results: mut<IdList<TypedExpression>>): void {
        design();
    }

    tell(
        context: mut<Context>,
        solution: mut<Inference>,
        input: TypeId,
        defaults: boolean,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    fits(
        context: mut<Context>,
        rows: TypedRows,
        input: TypeId,
        grades: mut<Uint32Vector>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    list(values: mut<PairIndex>): void {
        design();
    }
}

export function brackets(context: Context, root: NodeId, reports: mut<Reports>): Brackets {
    design();
}

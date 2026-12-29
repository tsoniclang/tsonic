/** [lld]
 * Owns: the types of the returns that count, and the error for a mixed function
 * Excludes: when it is asked
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type ImplicitlyCopyable, type mut, type owned } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Types } from "../../types/formation/formation.js";
import { ReturnSource } from "../../signatures/types/results.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { StatementId } from "./statements.js";

export class Unresolved implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly declaration: DeclarationId;

    constructor(site: NodeId, declaration: DeclarationId) {
        design();
    }
}

export class Returned {
    readonly type: TypeId;
    readonly sources: List<ReturnSource>;
    readonly ends: boolean;

    constructor(type: TypeId, sources: owned<List<ReturnSource>>, ends: boolean) {
        design();
    }
}

export class Way implements ImplicitlyCopyable {
    readonly statement: StatementId;
    readonly node: NodeId;
    readonly value: ReturnSource | null;

    constructor(statement: StatementId, node: NodeId, value: ReturnSource | null) {
        design();
    }
}

export function conclude(
    types: mut<Types>,
    syntax: Syntax,
    ways: List<Way>,
    end: Span | null,
    reports: mut<Reports>,
): Returned | null {
    design();
}

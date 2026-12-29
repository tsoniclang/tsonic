import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueRESULT02 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindNever, kindVoid } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { ReturnSource } from "../../signatures/types/results.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { StatementId } from "./statements.js";

// A use of a function whose result is not known yet. The check ends there, and another one follows when it is known.
export class Unresolved implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly declaration: DeclarationId;

    constructor(site: NodeId, declaration: DeclarationId) {
        this.site = site;
        this.declaration = declaration;
    }
}

// What the body gives. It can have type parameters of its declaration, and no `Task` for one that waits.
export class Returned {
    readonly type: TypeId;
    readonly sources: List<ReturnSource>;
    // False if every way throws or never ends.
    readonly ends: boolean;

    constructor(type: TypeId, sources: owned<List<ReturnSource>>, ends: boolean) {
        this.type = type;
        this.sources = move(sources);
        this.ends = ends;
    }
}

// A `return` that control reaches. A finalizer can still replace it.
export class Way implements ImplicitlyCopyable {
    readonly statement: StatementId;
    readonly node: NodeId;
    // The expression and its type. Null for a `return` without one.
    readonly value: ReturnSource | null;

    constructor(statement: StatementId, node: NodeId, value: ReturnSource | null) {
        this.statement = statement;
        this.node = node;
        this.value = value;
    }
}

// The place of the first way that ends without a value. A body without one gives `null`.
function silent(types: Types, ways: List<Way>): NodeId | null {
    for (let position: uint32 = 0; position < rowCount(ways); position += 1) {
        const way: Way = rowAt(ways, position);
        const value = way.value;
        if (value === null || types.kind(value.type).same(kindVoid)) {
            return way.node;
        }
    }
    return null;
}

// The ways that give a value. A value that never arrives is a way that throws.
function given(types: Types, ways: List<Way>): List<ReturnSource> {
    let result = createList<ReturnSource>();
    for (let position: uint32 = 0; position < rowCount(ways); position += 1) {
        const value = rowAt(ways, position).value;
        if (value === null || types.kind(value.type).same(kindVoid) || types.kind(value.type).same(kindNever)) {
            continue;
        }
        appendRow(result, value);
    }
    return move(result);
}

function united(types: mut<Types>, sources: List<ReturnSource>, site: Span, reports: mut<Reports>): TypeId | null {
    let members = new IdList<TypeRow>();
    let seen = new PairIndex();
    for (let position: uint32 = 0; position < rowCount(sources); position += 1) {
        const type = rowAt(sources, position).type;
        if (seen.insert(type.position, 0, 0) === null) {
            members.append(type);
        }
    }
    return members.count() === 1 ? members.at(0) : types.union(members, reports, site);
}

// The result of a body from its `return` statements. `end` is the closing brace if control gets there.
export function conclude(
    types: mut<Types>,
    syntax: Syntax,
    ways: List<Way>,
    end: Span | null,
    reports: mut<Reports>,
): Returned | null {
    const empty = silent(types, ways);
    let sources = given(types, ways);
    const ends = empty !== null || end !== null;
    if (rowCount(sources) === 0) {
        const type = ends || rowCount(ways) === 0 ? types.primitive(kindVoid) : types.primitive(kindNever);
        return new Returned(type, move(sources), ends);
    }
    const first = syntax.span(rowAt(sources, 0).node);
    if (ends) {
        const site = empty === null ? end : syntax.span(empty);
        if (site !== null) {
            reports.report(Finding.plain(issueRESULT02, site, first));
        }
        return null;
    }
    const type = united(types, sources, first, reports);
    return type === null ? null : new Returned(type, move(sources), true);
}

/** [lld]
 * Owns: Arm facts, forks, invalidation, loop inputs and continuing exits
 * Excludes: Loans, moves and cleanup
 * Keep one subject id for each stable region in the ordinary fact paths. It denotes both the narrowed
 * type and the sealed evidence for this occurrence. Intersect possible arms for a test and exclude
 * the matched arms on the false edge. Union the surviving types at a join and keep only evidence
 * guaranteed on every incoming path. Restore on fork rewind. Invalidate overlapping places on move,
 * replacement, escape for change or exclusive borrow. Do not propagate a place fact to an unrelated
 * input of the same type.
 * A path joined with its own refinement at the same type keeps the
 * original fact id. Apply this absorption before building an alternative.
 * Otherwise each trip around a loop adds a redundant nested disjunction.
 * For equal types keep identical facts once outside the disjunction. Compare
 * the remaining alternatives as sets of predicate ids, flattening Either
 * without distributing over Together. If one side already contains the
 * other, keep the covering path id. Charge the visited terms as flow work.
 * Rejoining an identical back edge cannot add a fact, scope or alternative.
 * When the arms justify a fact differently, combine their known predicates
 * with Together on an edge and Either between edges. A single closed arm
 * can give Equal when the opposite arm has a condition. An unconstrained
 * open arm gives no evidence. Use the ordinary proof for the resulting fact.
 * An untouched place has no fact. Reading it with no lexical scope returns the existing TypeId.
 * Allocate fact ids only on updates to the existing flow paths. Do not allocate a scope for a plain
 * union split with no new predicate.
 */

import type { Subject, SubjectId } from "../../types/formation/bounds.js";
import { design } from "../../design.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Facts } from "../../flow/facts.js";
import { Fork as Forked, type Merge, Paths } from "../../flow/paths.js";
import type { Passage } from "../../flow/routes.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { type ExpressionId } from "../rows/expressions.js";

type States = Facts<Region, Subject>;
export type Exits = Paths<Region, Subject>;

export function exits(mark: uint32): Exits {
    design();
}

export class Union implements Merge<Region, Subject>, Passage<Region, Subject> {
    constructor(types: mut<Types>, reports: mut<Reports>, site: Span) {
        design();
    }

    admit(this: mut<Union>, work: uint32): boolean {
        design();
    }

    narrow(this: mut<Union>, previous: SubjectId | null, type: TypeId): SubjectId {
        design();
    }

    both(this: mut<Union>, _key: RegionId, path: SubjectId, end: SubjectId): SubjectId {
        design();
    }

    merge(this: mut<Union>, _key: RegionId, left: SubjectId | null, right: SubjectId | null): SubjectId | null {
        design();
    }
}

export type Fork = Forked<Region, Subject>;

export function forked(mark: uint32): Fork {
    design();
}

export class StaticFact implements ImplicitlyCopyable {
    readonly term: SubjectId | null;

    constructor(term: SubjectId | null) {
        design();
    }
}

export class Narrowing {
    facts: States;
    inputs: PairIndex;
    refused: PairIndex;
    written: IdList<Region>;

    constructor() {
        design();
    }

    staticFact(site: NodeId): StaticFact | null {
        design();
    }

    enclose(this: mut<Narrowing>, outer: Narrowing): void {
        design();
    }

    watch(this: mut<Narrowing>): void {
        design();
    }

    watched(): uint32 {
        design();
    }

    unwatch(this: mut<Narrowing>): void {
        design();
    }

    forgetAnswer(this: mut<Narrowing>): void {
        design();
    }

    atRead(types: Types, rows: TypedRows, id: ExpressionId): Subject | null {
        design();
    }

    current(types: Types, rows: TypedRows, id: ExpressionId): TypeId | null {
        design();
    }

    doubt(this: mut<Narrowing>, rows: mut<TypedRows>, never: SubjectId): void {
        design();
    }

    doubted(rows: TypedRows): boolean {
        design();
    }

    exclusive(
        this: mut<Narrowing>,
        types: Types,
        rows: mut<TypedRows>,
        id: ExpressionId,
        site: Span,
        reports: mut<Reports>,
    ): void {
        design();
    }

    contents(this: mut<Narrowing>, rows: mut<TypedRows>, id: ExpressionId, site: Span, reports: mut<Reports>): void {
        design();
    }

    assign(
        this: mut<Narrowing>,
        rows: mut<TypedRows>,
        id: ExpressionId,
        fact: SubjectId | null,
        site: Span,
        reports: mut<Reports>,
    ): void {
        design();
    }

    invalidate(this: mut<Narrowing>, rows: mut<TypedRows>, id: ExpressionId, site: Span, reports: mut<Reports>): void {
        design();
    }

    collect(
        this: mut<Narrowing>,
        destination: mut<Exits>,
        types: mut<Types>,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    split(
        this: mut<Narrowing>,
        rows: TypedRows,
        test: ExpressionId,
        types: mut<Types>,
        site: Span,
        reports: mut<Reports>,
    ): Fork {
        design();
    }

    remember(
        this: mut<Narrowing>,
        id: ExpressionId,
        fork: owned<Fork>,
        types: mut<Types>,
        site: Span,
        reports: mut<Reports>,
    ): void {
        design();
    }
}

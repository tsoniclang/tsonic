/** [lld]
 * Owns: Arm facts, forks, invalidation, loop inputs and continuing exits
 * Excludes: Loans, moves and cleanup
 */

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
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { type ExpressionId } from "../rows/expressions.js";

type States = Facts<Region, TypeRow>;
export type Exits = Paths<Region, TypeRow>;

export function exits(mark: uint32): Exits {
    design();
}

export class Union implements Merge<Region, TypeRow>, Passage<Region, TypeRow> {
    constructor(types: mut<Types>, reports: mut<Reports>, site: Span) {
        design();
    }

    admit(this: mut<Union>, work: uint32): boolean {
        design();
    }

    both(this: mut<Union>, _key: RegionId, path: TypeId, end: TypeId): TypeId {
        design();
    }

    merge(this: mut<Union>, _key: RegionId, left: TypeId | null, right: TypeId | null): TypeId | null {
        design();
    }
}

export type Fork = Forked<Region, TypeRow>;

export function forked(mark: uint32): Fork {
    design();
}

export class StaticFact implements ImplicitlyCopyable {
    readonly term: TypeId | null;

    constructor(term: TypeId | null) {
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

    current(rows: TypedRows, id: ExpressionId): TypeId | null {
        design();
    }

    doubt(this: mut<Narrowing>, rows: mut<TypedRows>, never: TypeId): void {
        design();
    }

    doubted(rows: TypedRows): boolean {
        design();
    }

    exclusive(this: mut<Narrowing>, rows: mut<TypedRows>, id: ExpressionId, site: Span, reports: mut<Reports>): void {
        design();
    }

    contents(this: mut<Narrowing>, rows: mut<TypedRows>, id: ExpressionId, site: Span, reports: mut<Reports>): void {
        design();
    }

    assign(
        this: mut<Narrowing>,
        rows: mut<TypedRows>,
        id: ExpressionId,
        fact: TypeId | null,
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

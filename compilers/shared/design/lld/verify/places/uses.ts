/** [lld]
 * Owns: Trace the grants used by an operand, whether a loan can be used, and which loan is the cause
 * Excludes: Findings
 */

import { design } from "../../design.js";
import { type SlotId } from "../../core/storage/slot.js";
import { IdList } from "../../base/identity/list.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Records } from "./records.js";
import type { Ledger } from "./access.js";
import type { Lending, SupportId } from "../state/supports.js";

export class Window implements ImplicitlyCopyable {
    readonly since: OperationId | null;
    readonly now: OperationId;

    constructor(since: OperationId | null, now: OperationId) {
        design();
    }

    has(operation: OperationId): boolean {
        design();
    }
}

export class Endings {
    active: boolean;

    constructor() {
        design();
    }

    leave(this: mut<Endings>, scope: ScopeId, edge: Edge, end: OperationId | null): void {
        design();
    }

    until(this: mut<Endings>, rank: uint32): void {
        design();
    }

    done(this: mut<Endings>): void {
        design();
    }

    /** [lld] A completed inner scope or an earlier duty in this scope, excluding the pending return. */
    past(records: Records, slot: SlotId): boolean {
        design();
    }

    needed(ledger: Ledger, support: SupportId): boolean {
        design();
    }
}

export class Search {
    constructor() {
        design();
    }

    alone(
        this: mut<Search>,
        ledger: mut<Ledger>,
        held: Lending,
        endings: Endings,
        cell: RegionId,
        window: Window,
    ): boolean {
        design();
    }

    cause(
        this: mut<Search>,
        ledger: mut<Ledger>,
        held: Lending,
        endings: Endings,
        cell: RegionId,
        window: Window,
    ): RegionId | null {
        design();
    }
}

export function loansIn(ledger: mut<Ledger>, held: Lending, region: RegionId, found: mut<IdList<Region>>): void {
    design();
}

export function endUses(ledger: mut<Ledger>, held: Lending, slot: SlotId, cells: IdList<Region>): void {
    design();
}

export function liveUses(ledger: mut<Ledger>, held: Lending, slot: SlotId, cell: RegionId): void {
    design();
}

export function observe(ledger: mut<Ledger>, held: Lending, operation: OperationId, put: boolean): void {
    design();
}

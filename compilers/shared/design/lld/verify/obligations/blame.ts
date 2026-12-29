/** [lld]
 * Owns: The findings for a loan that cannot be used, also at the end of a scope: ACCESS03 and LOAN02
 * Excludes: Accesses
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { type Edge } from "../../core/bodies/edge.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type SlotId } from "../../core/storage/slot.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Ledger } from "../places/access.js";
import { Journal, Misuse } from "../places/journal.js";
import { type Recording } from "../state/recording.js";
import type { Lending } from "../state/supports.js";
import { Endings } from "../places/uses.js";

export function spanOf(ledger: Ledger, operation: OperationId): Span {
    design();
}

export function filledAt(ledger: Ledger, slot: SlotId, otherwise: Span): Span {
    design();
}

export function declared(ledger: Ledger, slot: SlotId, otherwise: Span): Span {
    design();
}

export class Blame {
    journal: Journal;
    endings: Endings;
    recording: Recording;

    constructor() {
        design();
    }

    add(this: mut<Blame>, entry: Misuse): void {
        design();
    }

    rewind(this: mut<Blame>, mark: uint32): void {
        design();
    }

    use(this: mut<Blame>, ledger: mut<Ledger>, held: mut<Lending>, cell: RegionId, operation: OperationId): boolean {
        design();
    }

    clash(
        this: mut<Blame>,
        ledger: mut<Ledger>,
        held: Lending,
        cell: RegionId,
        first: OperationId,
        now: OperationId,
    ): boolean {
        design();
    }

    unpin(this: mut<Blame>, ledger: mut<Ledger>, held: Lending, pin: SlotId, operation: OperationId): void {
        design();
    }

    useAll(
        this: mut<Blame>,
        ledger: mut<Ledger>,
        held: mut<Lending>,
        cells: IdList<Region>,
        operation: OperationId,
    ): boolean {
        design();
    }

    certain(this: mut<Blame>, ledger: Ledger, code: DiagnosticCode, operation: OperationId): void {
        design();
    }

    waited(this: mut<Blame>, ledger: mut<Ledger>, held: Lending, result: SlotId, returned: OperationId): void {
        design();
    }

    release(
        this: mut<Blame>,
        ledger: mut<Ledger>,
        held: Lending,
        slot: SlotId,
        cells: IdList<Region>,
        edge: Edge,
    ): void {
        design();
    }
}

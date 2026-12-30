/** [lld]
 * Data and work: Value-position obligations, pending forwarding edges and rollback of speculative obligations
 * Excludes: type construction
 * A predicate, unapplied constructor or static term cannot inhabit an ordinary value position. Defer
 * value checks for an unresolved application, then recheck them on the normalized result. Restore the
 * pending range on failed trials.
 */

import { design } from "../../design.js";
import { type TypeId } from "../rows/type-rows.js";
import { issueSIG01, issueSIG02, issueSIG05 } from "../../diagnostics/codes.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import { Finding } from "../../diagnostics/finding.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Types } from "../formation/formation.js";
import type { DiagnosticCode } from "../../diagnostics/detail.js";

class ValuePosition implements ImplicitlyCopyable {
    private readonly diagnostic: DiagnosticCode;
    readonly lent: boolean;

    constructor(diagnostic: DiagnosticCode, lent: boolean) {
        this.diagnostic = diagnostic;
        this.lent = lent;
    }

    missing(site: Span): Finding {
        design();
    }
}

export type { ValuePosition };

export const inputPosition = new ValuePosition(issueSIG01, false);
export const lentPosition = new ValuePosition(issueSIG01, true);
export const armPosition = new ValuePosition(issueSIG02, false);
export const storagePosition = new ValuePosition(issueSIG05, false);

export function sized(types: Types, type: TypeId, reports: mut<Reports>, site: Span): boolean {
    design();
}

export class SubstitutionMark implements ImplicitlyCopyable {
    readonly serial: uint32;

    constructor(serial: uint32) {
        design();
    }
}

export class ValueRequirements {
    constructor() {
        design();
    }

    get(owner: DeclarationId, slot: uint32): ValuePosition | null {
        design();
    }

    value(
        this: mut<ValueRequirements>,
        types: Types,
        type: TypeId,
        reason: ValuePosition,
        reports: mut<Reports>,
        site: Span,
    ): boolean {
        design();
    }

    forward(
        this: mut<ValueRequirements>,
        types: Types,
        owner: DeclarationId,
        slot: uint32,
        actual: TypeId,
        site: Span,
    ): void {
        design();
    }

    mark(this: mut<ValueRequirements>, images: uint32): SubstitutionMark {
        design();
    }

    keep(this: mut<ValueRequirements>, mark: SubstitutionMark): void {
        design();
    }

    rewind(this: mut<ValueRequirements>, mark: SubstitutionMark): uint32 {
        design();
    }

    assertComplete(): void {
        design();
    }

    finishRequirements(this: mut<ValueRequirements>, types: Types, reports: mut<Reports>): boolean {
        design();
    }
}

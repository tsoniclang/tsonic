/** [lld]
 * Data and work: Identity, bottom, inclusion, compatible absence, copy and plain storage requirements. A copy query
 *   walks only records and unions, charging each distinct composite once in field or arm order. Other types answer
 *   directly.
 * Excludes: implicit numeric promotion
 */

import { design } from "../../design.js";
import type { Types } from "../formation/formation.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type TransferCapability, copyable, implicitlyCopyable } from "../../names/declarations/standard.js";
import { type TypeId } from "../rows/type-rows.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";

export class CopyRequirement implements ImplicitlyCopyable {
    readonly grant: TransferCapability;

    constructor(grant: TransferCapability) {
        this.grant = grant;
    }
}

export const explicitCopy = new CopyRequirement(copyable);
export const implicitCopy = new CopyRequirement(implicitlyCopyable);

export function grantsTransfer(offered: TransferCapability | null, required: TransferCapability): boolean {
    design();
}

export function contractConversion(types: Types, expected: TypeId, actual: TypeId): boolean {
    design();
}

export function accepts(types: Types, expected: TypeId, actual: TypeId, reports: mut<Reports>, site: Span): boolean {
    design();
}

export function joinAbsence(
    types: mut<Types>,
    left: TypeId,
    right: TypeId,
    reports: mut<Reports>,
    site: Span,
): TypeId | null {
    design();
}

export function offersCopy(types: Types, type: TypeId, requirement: CopyRequirement): boolean {
    design();
}

export function supportsPlain(types: Types, type: TypeId, reports: mut<Reports>, site: Span): boolean {
    design();
}

export function supportsCopy(
    types: Types,
    type: TypeId,
    requirement: CopyRequirement,
    reports: mut<Reports>,
    site: Span,
): boolean {
    design();
}

/** [lld]
 * Data and work: Identity, bottom, inclusion, compatible absence, copy and plain storage requirements. A copy query
 *   walks only records and unions, charging each distinct composite once in field or arm order. Other types answer
 *   directly.
 * Excludes: implicit numeric promotion
 * For a scoped subject derive storage and transfer rights from its normalized assumptions, checked
 * class grants and the existing structural rules. Preserve scope while descending. An alternative
 * grants only what holds on every path. The plain and copy queries are projections of those facts.
 * They never infer a new assumption.
 * Dispatch an unscoped TypeId to the direct structural operation before any proof or scope work.
 * Preserve the current constant cost for a primitive or a nominal grant.
 * Compare a refinement by its interned identity. No inclusion edge
 * connects it to its base. Reuse the base answer for Copy, implicit copy,
 * Clone, Send and Sync. Answer no for Plain and zero construction.
 * In a union select the logical arm before any storage projection.
 * A primitive or refinement meets BaseSet precisely when its underlying
 * scalar belongs. An open subject must meet it on every remaining path.
 * Compare a forwarded set by inclusion. Do not add equality to any member.
 * The bound grants the copy and transfer properties common to all such
 * scalars and same-subject equality. No zero, Plain or numeric right
 * arises, even from a singleton. Ordinary numeric bounds stay exact.
 */

import type { Subject } from "../formation/bounds.js";
import { design } from "../../design.js";
import type { Types } from "../formation/formation.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import {
    type ThreadCapability,
    type PlainCapability,
    type TransferCapability,
    copyable,
    implicitlyCopyable,
} from "../../names/declarations/standard.js";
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

// Equal qualifiers of two function types, equal access of their inputs and equal origins of their results.
// The types at these places may differ.
export function sameConvention(types: Types, first: TypeId, other: TypeId): boolean {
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

// [lld] Project a guaranteed capability from lexical facts, including the elementary storage
// grants. Structural thread derivation, trusted classes and method obligations stay in
// signatures/types/threads.
export function assumes(
    types: Types,
    subject: Subject,
    right: CopyRequirement | PlainCapability | ThreadCapability,
): boolean {
    design();
}

export function offersCopy(types: Types, subject: Subject, requirement: CopyRequirement): boolean {
    design();
}

export function supportsPlain(types: Types, subject: Subject, reports: mut<Reports>, site: Span): boolean {
    design();
}

export function supportsCopy(
    types: Types,
    subject: Subject,
    requirement: CopyRequirement,
    reports: mut<Reports>,
    site: Span,
): boolean {
    design();
}

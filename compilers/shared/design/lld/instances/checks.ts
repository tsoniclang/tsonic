/** [lld]
 * Discharge each dependent integer check once per selected instance before inactive
 * operations are removed. Visit constant operations in both arms, including nested ones.
 * Report IntegerOverflow from pair or single at its origin with the selected domain and
 * the instantiation site. Preserve the existing shift and bounds findings independently.
 * Owns: Repartition the tests that are left and discharge delayed checks on actual inputs
 * Excludes: Running a verifier rule
 */

import { design } from "../design.js";
import type { Arena } from "../base/identity/arena.js";
import { IdList } from "../base/identity/list.js";
import type { BodyRows } from "../core/bodies/body.js";
import { ArrayBuild } from "../core/operations/build.js";
import { type Constant } from "../core/storage/constant.js";
import { type ExternalId } from "../core/storage/key.js";
import type { Origin } from "../core/storage/origin.js";
import { Bound } from "../core/operations/compute.js";
import type { OperationRow } from "../core/operations/operation.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { IntegerOverflow } from "../types/domains/arithmetic.js";
import type { Span } from "../source/span.js";
import type { Types } from "../types/formation/formation.js";
import type { NumericBits } from "../platform/bits.js";
import type { Partition, TypeId, TypeRow } from "../types/rows/type-rows.js";
import { type InvalidShift, Numbers } from "./numbers.js";
import type { Relocation } from "./relocate.js";

export class Locations implements ImplicitlyCopyable {
    readonly primary: Span;
    readonly related: Span;

    constructor(primary: Span, related: Span) {
        design();
    }
}

export interface Sites {
    operation(origin: Origin): Span;
    shift(origin: Origin): Locations;
    index(row: Bound, origin: Origin): Locations;
    part(origin: Origin, input: uint32): Locations;
    typeArgument(origin: Origin, input: uint32): Locations;
    array(origin: Origin): Span;
    lacking(origin: Origin): Finding;
    refused(target: ExternalId, origin: Origin, reports: mut<Reports>): boolean;
    excludes(target: ExternalId, input: uint32): boolean;
    input(origin: Origin, target: ExternalId, position: uint32): Locations;
}

export class Dimensions {
    readonly constants: borrow<Arena<Constant>, constants>;
    readonly site: Span;

    constructor(constants: Arena<Constant>, sites: Sites, site: Span) {
        design();
    }

    /** [lld] Report an unrepresentable result at the arithmetic operation with this instance as context. */
    overflow(issue: IntegerOverflow, origin: Origin, reports: mut<Reports>): void {
        design();
    }

    shift(count: InvalidShift, origin: Origin, reports: mut<Reports>): void {
        design();
    }

    bound(index: uint32, size: uint32, row: Bound, origin: Origin, reports: mut<Reports>): void {
        design();
    }

    part(at: NumericBits | null, size: uint32 | null, origin: Origin, input: uint32, reports: mut<Reports>): boolean {
        design();
    }

    called(types: Types, map: Relocation, numbers: Numbers, row: OperationRow, reports: mut<Reports>): boolean {
        design();
    }

    array(types: Types, map: Relocation, op: ArrayBuild, origin: Origin, reports: mut<Reports>): boolean {
        design();
    }
}

export function divide(
    types: mut<Types>,
    source: TypeId,
    arms: IdList<TypeRow>,
    reports: mut<Reports>,
    site: Span,
): Partition | null {
    design();
}

export function checks(
    types: mut<Types>,
    rows: BodyRows,
    map: mut<Relocation>,
    dimensions: Dimensions,
    reports: mut<Reports>,
): boolean {
    design();
}

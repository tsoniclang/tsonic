/** [lld]
 * Owns: Signature origins projected to numbered input and result positions for each instance
 * Data and work: For an owned result, include the selected stored loans of
 *   its source. Include the source itself only where the declaration
 *   permits a new loan. Project these choices separately for each part.
 * Excludes: Body analysis
 */

import { design } from "../../design.js";
import type { ExternalId, InstanceId } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { CallableHeader } from "../../signatures/types/publication.js";
import type { Span } from "../../source/span.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import { OriginPromise } from "../../verify/state/evidence.js";
import type { Selected } from "../../typing/rows/targets.js";
import { Loans } from "./positions.js";

export class Promises {
    loans: Loans;

    constructor() {
        design();
    }

    fragment(this: mut<Promises>, headers: mut<Headers>, result: TypeId): CallableHeader {
        design();
    }

    copy(
        this: mut<Promises>,
        bindings: Bindings,
        headers: mut<Headers>,
        result: TypeId,
        site: Span,
        reports: mut<Reports>,
    ): CallableHeader | null {
        design();
    }

    declare(
        this: mut<Promises>,
        bindings: Bindings,
        headers: Headers,
        target: Selected,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    external(
        this: mut<Promises>,
        bindings: Bindings,
        headers: Headers,
        target: Selected,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    bound(
        this: mut<Promises>,
        bindings: Bindings,
        headers: Headers,
        target: Selected,
        signature: TypeId,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    slot(
        this: mut<Promises>,
        bindings: Bindings,
        headers: Headers,
        target: Selected,
        position: uint32,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    signatureOfSlot(seen: TypeId, position: uint32): TypeId {
        design();
    }

    ofSlot(seen: TypeId, position: uint32): borrow<List<OriginPromise>, this> {
        design();
    }

    ofMethod(receiver: TypeId, signature: TypeId): borrow<List<OriginPromise>, this> {
        design();
    }

    callable(
        this: mut<Promises>,
        bindings: Bindings,
        headers: mut<Headers>,
        type: TypeId,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    ofType(type: TypeId): borrow<List<OriginPromise>, this> {
        design();
    }

    of(id: InstanceId): borrow<List<OriginPromise>, this> {
        design();
    }
    ofExternal(id: ExternalId): borrow<List<OriginPromise>, this> {
        design();
    }
}

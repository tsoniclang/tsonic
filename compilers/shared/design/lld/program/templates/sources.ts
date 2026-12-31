/** [lld]
 * Responsibility: Keep the selected source of a helper and find the ordinary declarations with explicit requests
 */

import { design } from "../../design.js";
import type { PairIndex } from "../../base/identity/pair-index.js";
import type { InstanceKey } from "../../core/storage/key.js";
import type { GroupCode } from "../../instances/template.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Arena } from "../../base/identity/arena.js";
import { IdList } from "../../base/identity/list.js";
import type { Body } from "../../core/bodies/body.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Demand } from "../applications/demand.js";
import { type BodyOutput, type Source } from "../applications/translation.js";

// Keep the selections made during the actual publication of a body and its arrows.
export class ObservedBody {
    readonly instance: uint32;
    readonly key: InstanceKey;
    readonly signature: TypeId;
    readonly relocation: PairIndex | null;
    readonly calls: PairIndex;

    constructor(
        instance: uint32,
        key: InstanceKey,
        signature: TypeId,
        relocation: owned<PairIndex | null>,
        code: GroupCode,
    ) {
        design();
    }
}

/** [lld] Source checking reported a refusal before any lowering, projection or layout request for this body. */
export class RefusedSource implements ImplicitlyCopyable {}

export class Sources {
    applications: Arena<ObservedBody> | null;
    // Only final translations outside the working cache. Never a new source for compilation.
    retired: Arena<Source> | null;
    retainedCount(): uint32 {
        design();
    }
    retained(index: uint32): borrow<Source, this> {
        design();
    }
    saving: boolean;
    applied: boolean;
    settled: boolean;

    constructor() {
        design();
    }

    select(this: mut<Sources>, bindings: Bindings, headers: Headers): void {
        design();
    }

    mark(this: mut<Sources>, id: DeclarationId): void {
        design();
    }

    has(id: DeclarationId): boolean {
        design();
    }

    /** [lld]
     * A checked body is finished if its translation is complete or its check already
     * reported a finding. Forget refused declarations together with the findings
     * discarded after a speculative search. An awaiting translation remains open.
     */
    finished(id: DeclarationId): boolean {
        design();
    }

    keep(this: mut<Sources>, id: DeclarationId, source: owned<Source>): void {
        design();
    }

    at(id: DeclarationId): borrow<Source, this> {
        design();
    }

    forget(this: mut<Sources>): void {
        design();
    }

    forgetRefused(this: mut<Sources>): void {
        design();
    }

    selected(): IdList<Declaration> {
        design();
    }

    /** [lld] A hit reuses typed input only. Both paths pass output to define for fresh bodies and local ids. */
    translate(
        this: mut<Sources>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        id: DeclarationId,
        output: mut<BodyOutput>,
        reports: mut<Reports>,
    ): List<Body> | RefusedSource | null {
        design();
    }
}

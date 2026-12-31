/** [lld]
 * Keep the field header type next to the closed component. Equal actuals on two different binders must leave their two field types distinct.
 * Owns: Reachable layouts, fields, hooks and cleanup parts in the program
 * Include exposed argument layouts without propagating any duty from their values.
 * For a closed class request its stated unconditional thread proofs. Leave derived
 * capabilities and conditional promises to uses that require them.
 * Excludes: Physical representation
 * Demand only closed value types. Static actuals participate in the enclosing type identity. Never
 * request layout of a condition, static argument or constructor. Resolve an extent before its element
 * layout is consumed.
 * For a refinement keep its closed id. Select the representation of
 * its base without adding a field, hook, wrapper or constructor. None
 * of its predicate arguments contributes an owned part or a layout.
 */

import { design } from "../../design.js";
import type { InstanceId, InstanceKey } from "../../core/storage/key.js";
import { ClassForm, Field } from "../../core/storage/layout.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { ClassHeader } from "../../signatures/types/publication.js";
import type { Span } from "../../source/span.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import { type Duty } from "../../verify/state/evidence.js";
import type { ProgramRows } from "../rows/program.js";

export function externalId(bindings: Bindings, declaration: DeclarationId): string | null {
    design();
}

export function declarationForm(
    bindings: Bindings,
    owner: DeclarationId,
    header: ClassHeader,
    rows: mut<ProgramRows>,
): ClassForm {
    design();
}

export class Layouts {
    private readonly bindings: borrow<Bindings, bindings>;

    constructor(bindings: Bindings) {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): TypeId {
        design();
    }
    hook(headers: Headers, type: TypeId): DeclarationId | null {
        design();
    }

    terminal(declaration: DeclarationId): boolean {
        design();
    }

    hooked(declaration: DeclarationId): boolean {
        design();
    }

    definition(declaration: DeclarationId): Span {
        design();
    }

    shared(headers: Headers, type: TypeId): boolean {
        design();
    }

    owes(headers: Headers, type: TypeId): boolean {
        design();
    }

    duty(headers: Headers, type: TypeId): Duty {
        design();
    }

    fieldCount(headers: Headers, type: TypeId): uint32 {
        design();
    }

    noSource(headers: Headers, type: TypeId, position: uint32): boolean {
        design();
    }

    /** [lld] The step is `declaredStep` of the original declaration for a class, and `namedStep` of the names of the type for a record. */
    field(headers: Headers, type: TypeId, position: uint32): Field {
        design();
    }

    // Stored arguments of a native handle contribute neither release nor cleanup loan reads.
    releasesValue(type: TypeId): boolean {
        design();
    }
    readsLoans(type: TypeId): boolean {
        design();
    }

    copies(type: TypeId): boolean {
        design();
    }

    failing(type: TypeId): boolean {
        design();
    }
    doubtful(type: TypeId): boolean {
        design();
    }
    concealing(type: TypeId): boolean {
        design();
    }

    markReader(this: mut<Layouts>, type: TypeId): void {
        design();
    }

    include(this: mut<Layouts>, headers: Headers, type: TypeId): void {
        design();
    }

    application(this: mut<Layouts>, headers: Headers, key: InstanceKey): void {
        design();
    }

    signature(this: mut<Layouts>, headers: Headers, type: TypeId): void {
        design();
    }

    siteOf(headers: Headers, type: TypeId, other: Span): Span {
        design();
    }

    components(
        this: mut<Layouts>,
        headers: mut<Headers>,
        other: Span,
        published: ProgramRows | null,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    propagate(this: mut<Layouts>): void {
        design();
    }

    publish(headers: Headers, type: TypeId, hook: InstanceId | null, ends: boolean, rows: mut<ProgramRows>): void {
        design();
    }
}

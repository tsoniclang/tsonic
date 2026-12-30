/** [lld]
 * Owns: What the end of a scope, and a return that waits, do to the loans
 * Excludes: Operations
 */

import { design } from "../../design.js";
import type { Body } from "../../core/bodies/body.js";
import type { Edge } from "../../core/bodies/edge.js";
import { type ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type SlotId } from "../../core/storage/slot.js";
import type { Crossings } from "../effects/crossings.js";
import { type borrow, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { Ledger } from "../places/access.js";
import { Blame } from "./blame.js";
import type { Course } from "../effects/course.js";
import type { Scopes } from "../state/scopes.js";
import type { Lending } from "../state/supports.js";

export class ScopeExit implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly edge: Edge;

    constructor(scope: ScopeId, edge: Edge) {
        design();
    }
}

export class Closing {
    private readonly body: borrow<Body, course>;
    private readonly scopes: borrow<Scopes, scopes>;

    constructor(course: Course, scopes: Scopes) {
        design();
    }

    asked(): boolean {
        design();
    }

    /** [lld] Cross after the hooks preceding the wait and before later hooks and final delivery. */
    leave(
        ledger: mut<Ledger>,
        blame: mut<Blame>,
        held: mut<Lending>,
        exit: ScopeExit,
        crossings: mut<Crossings>,
    ): boolean {
        design();
    }

    wait(this: mut<Closing>, slot: SlotId, source: OperationId): void {
        design();
    }

    abandon(ledger: mut<Ledger>, blame: mut<Blame>, held: mut<Lending>, slot: SlotId): boolean {
        design();
    }

    lose(ledger: mut<Ledger>, blame: mut<Blame>, held: mut<Lending>, slot: SlotId, edge: Edge): void {
        design();
    }

    quit(ledger: mut<Ledger>, held: mut<Lending>, scope: ScopeId, operation: OperationId): void {
        design();
    }

    empty(ledger: mut<Ledger>, held: mut<Lending>, scope: ScopeId): void {
        design();
    }
}

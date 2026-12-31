/** [lld]
 * Keep diagnostics of an invalid mandatory header application. Discard
 * trial state on suspension and never publish a partially selected call.
 * Owns: Check a source once and lower it for a given table of targets
 * Excludes: Choosing the roots
 * Replace the optional RequiredSize in Question with the originating Request. Translate the selected
 * call with its closed substitution and original use site. Reuse a successful answer by canonical
 * term, retaining each requester for attribution. Publish no answer on a failed trial.
 * On a required check use the declaration owning its node. A selected
 * static member inside an input is a prerequisite, never the owner of
 * the enclosing check. Question.record supplies the value independently
 * of the consumer. Question.answered alone does not admit an application.
 * Translate the checked term of a required call into the ordinary question
 * body in the projected declaration environment. Materialize the ordered
 * typed operands exactly once. A type operand uses the existing external
 * description operation with that closed subject, before the selected call.
 * Retain the original node for source attribution. Never look up an
 * overload again when forming a closed question.
 */

import { design } from "../../design.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Arena } from "../../base/identity/arena.js";
import type { Body } from "../../core/bodies/body.js";
import type { Constant } from "../../core/storage/constant.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ImplicitlyCopyable, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { InstanceKey } from "../../core/storage/key.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { type ReturnSource } from "../../signatures/types/results.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Request } from "../../types/rows/environments.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedBody, TypedRows } from "../../typing/rows/body.js";
import { Unresolved } from "../../typing/rows/returned.js";
import type { Demand } from "./demand.js";

export function generic(bindings: Bindings, headers: Headers, id: DeclarationId): boolean {
    design();
}

export function symbolic(bindings: Bindings, headers: Headers, key: InstanceKey): boolean {
    design();
}

/**
 * [lld] The two destinations of one translation. Constants belong to the current group. Stamps come from
 * the project even when a nested request uses a different arena. Neither borrow escapes in a finished body.
 */
export class BodyOutput {
    /** [lld] Append literal values only to this translation's arena. */
    constants: mut<Arena<Constant>, constants>;

    /** [lld] Reborrow the project's only source for formation and for any subsequent compaction. */
    stamps: mut<BodyStamps, stamps>;

    /** [lld] Pair the caller's destinations without allocating an independent counter. */
    constructor(constants: mut<Arena<Constant>>, stamps: mut<BodyStamps>) {
        design();
    }

    /**
     * [lld] Pass stamps to withoutIdleNames for each freshly sealed body, in the existing storage pass.
     * Restore body and arrow order before the layout check. No new proof is produced here.
     */
    stored(
        this: mut<BodyOutput>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        declaration: DeclarationId,
        lowered: owned<List<Body>>,
        reports: mut<Reports>,
    ): List<Body> | null {
        design();
    }
}

export class Source {
    readonly declaration: DeclarationId;
    readonly body: TypedBody;

    constructor(declaration: DeclarationId, body: owned<TypedBody>) {
        design();
    }

    rows(): borrow<TypedRows, this> {
        design();
    }

    result(): TypeId {
        design();
    }

    returns(): List<ReturnSource> {
        design();
    }

    scalar(): Scalar | string | null {
        design();
    }

    /** [lld] Send the same output to lower and storage, including nested arrow bodies and any discarded trials. */
    translate(
        headers: mut<Headers>,
        demand: mut<Demand>,
        output: mut<BodyOutput>,
        reports: mut<Reports>,
    ): List<Body> | null {
        design();
    }

    /** [lld] Translate with the caller's destinations before declaring dependencies. No owner comes from the cache. */
    define(
        headers: mut<Headers>,
        demand: mut<Demand>,
        output: mut<BodyOutput>,
        reports: mut<Reports>,
    ): List<Body> | null {
        design();
    }
}

/** [lld] Check module quotation declarations before selecting bodies or comparing target forms. They have no storage. */
export function moduleQuotes(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
    design();
}

export function request(
    bindings: Bindings,
    headers: mut<Headers>,
    id: DeclarationId,
    reports: mut<Reports>,
): Source | Unresolved | null {
    design();
}

export class Question implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly owner: DeclarationId;
    readonly needed: boolean;

    readonly request: Request | null;

    static required(bindings: Bindings, request: Request): Question {
        design();
    }

    answered(headers: Headers): boolean {
        design();
    }

    key(): uint32 {
        design();
    }

    // [lld] An initializer evaluates in its declared domain. Check the fit
    // [lld] against the requested domain at its written use before supplying it.
    record(bindings: Bindings, headers: mut<Headers>, term: TypeId, reports: mut<Reports>): boolean {
        design();
    }

    constructor(node: NodeId, owner: DeclarationId, needed: boolean, request: Request | null) {
        design();
    }
}

/** [lld] Select an ordinary read-only boolean call once in its declaration scope.
 * Publish only the selected term. Inference may ask for a missing result first.
 */
export function declareCheck(
    bindings: Bindings,
    headers: mut<Headers>,
    node: NodeId,
    marker: NodeId | null,
    reports: mut<Reports>,
): boolean | Unresolved {
    design();
}

export function ask(
    bindings: Bindings,
    headers: mut<Headers>,
    step: Question,
    reports: mut<Reports>,
): Source | Unresolved | null {
    design();
}

export function check(
    bindings: Bindings,
    headers: mut<Headers>,
    id: DeclarationId,
    reports: mut<Reports>,
): Source | Unresolved | null {
    design();
}

export function components(
    headers: mut<Headers>,
    demand: mut<Demand>,
    position: uint32,
    reports: mut<Reports>,
): boolean {
    design();
}

/**
 * [lld] Emit generated bodies through the same BodyOutput as ordinary ones.
 * A scalar conversion retains its result type and its selected refinement together.
 * Pass the project source to cloneBody. Keep the requesting origin and the sealed construct, ordered reads,
 * copies or calls, partial installations and completion supplied there. Do not build a second clone description.
 */
export function generated(
    headers: mut<Headers>,
    demand: mut<Demand>,
    position: uint32,
    reports: mut<Reports>,
    output: mut<BodyOutput>,
): List<Body> | null {
    design();
}

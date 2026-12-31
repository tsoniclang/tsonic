/** [lld]
 * At publication retain the answers needed for closed terms. Release all trial,
 * request and path state, including the source offsets in host text units.
 * Data and work: Substitution environments keyed by owner, self and ordered actuals
 * Excludes: lexical scopes
 * Queue uses of a calculation separately from the answer for a normalized
 * closed term. Retain each environment and span, including requests that share
 * an answer. An active key is a dependency cycle. A failed trial publishes
 * no request. Replace RequiredSize, site keys, projected sizes and conversions
 * with this one dependency queue for expressions, member constants and types.
 * Keep declared checks as ordered deferred Request rows by lexical
 * owner, even for an operand independent of every binder. Declaration
 * checking alone cannot enqueue these as concrete uses. Project them
 * at a committed application. Reuse the same owner index and term table.
 * Request.requireTrue distinguishes checking a result from reading it.
 * The node points to the original expression or check. Retain each use
 * site and environment independently, including when the term is known.
 * Keep open requests by owner and source order. A projected request keeps
 * its purpose. Rewind requests and all their indexes on a rejected trial.
 * Only the closed term keys the answer, independently of the requester.
 */

import { IdList } from "../../base/identity/list.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { design } from "../../design.js";
import type { Span } from "../../source/span.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { ImplicitlyCopyable, mut, owned, uint32 } from "../../platform/core.js";
import type { TypeId, TypeRange } from "./type-rows.js";

export class Environment implements ImplicitlyCopyable {
    readonly scope: uint32;
    readonly owner: DeclarationId;
    readonly self: TypeId | null;
    readonly actuals: TypeRange;
    readonly domain: uint32;
    readonly count: uint32;
    readonly asked: boolean;
    readonly local: boolean;

    constructor(scope: uint32, owner: DeclarationId, self: TypeId | null, actuals: TypeRange, asked: boolean | null) {
        design();
    }
}

export class Environments {
    constructor() {
        design();
    }

    lookup(owner: DeclarationId, key: uint32, self: TypeId | null): Environment | null {
        design();
    }

    knownBody(owner: DeclarationId, domain: uint32): Environment | null {
        design();
    }

    knownAnswers(owner: DeclarationId, domain: uint32): Environment | null {
        design();
    }

    body(this: mut<Environments>, owner: DeclarationId, range: TypeRange): Environment {
        design();
    }

    answers(this: mut<Environments>, owner: DeclarationId, range: TypeRange): Environment {
        design();
    }

    add(
        this: mut<Environments>,
        owner: DeclarationId,
        key: uint32,
        self: TypeId | null,
        range: TypeRange,
    ): Environment {
        design();
    }
}

/** [lld] Retain the chain per use. A cached answer carries no caller identity. */
export class CheckApplication implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly receiver: TypeId | null;
    readonly inputs: TypeRange;
    readonly site: Span;
    readonly caller: uint32 | null;

    constructor(owner: DeclarationId, receiver: TypeId | null, inputs: TypeRange, site: Span, caller: uint32 | null) {
        design();
    }
}

// The checked expression and its use can belong to different files.
export class CalculationSite implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly site: Span;

    constructor(node: NodeId, site: Span) {
        design();
    }
}

export class Request implements ImplicitlyCopyable {
    static value(term: TypeId, environment: Environment, node: NodeId, site: Span): Request {
        design();
    }

    readonly term: TypeId;
    readonly environment: Environment;
    readonly node: NodeId;
    readonly site: Span;
    /** [lld] A false answer fails this use even when supplied from the term cache. */
    readonly requireTrue: boolean;

    readonly path: uint32 | null;

    constructor(
        term: TypeId,
        environment: Environment,
        origin: CalculationSite,
        requireTrue: boolean,
        path: uint32 | null,
    ) {
        design();
    }
}

export class CalculationMark implements ImplicitlyCopyable {
    readonly requests: uint32;
    readonly fits: uint32;

    readonly paths: uint32;
    readonly deferred: uint32;
    readonly origins: uint32;

    constructor(requests: uint32, fits: uint32, paths: uint32, deferred: uint32, origins: uint32) {
        design();
    }
}

export class Calculations {
    /** [lld] Transfer the closed answer index after the last evaluation. */
    publish(this: owned<Calculations>, target: mut<Calculations>): void {
        design();
    }

    /** [lld] Check sites in declaration order, before any application needs their truth. */
    checks: IdList<Node>;
    constructor() {
        design();
    }

    through(this: mut<Calculations>, step: CheckApplication): uint32 {
        design();
    }

    path(position: uint32): CheckApplication {
        design();
    }

    // [lld] An associated template has an initializer locator independent of
    // [lld] the requesting occurrence. Carry it through partial projection.
    locate(this: mut<Calculations>, term: TypeId, node: NodeId): void {
        design();
    }
    origin(term: TypeId): NodeId | null {
        design();
    }

    // [lld] While forming prerequisites a closed read can block its enclosing
    // [lld] check. Only that dependency survives rollback. The driver consumes
    // [lld] it on the ordinary work stack and retries the check with its answer.
    resolving: boolean;
    blocked: Request | null;

    request(this: mut<Calculations>, use: Request): void {
        design();
    }

    // [lld] Read the checked input of a pending use before fitting it to a
    // [lld] candidate. A site locates its request and never keys an answer.
    input(node: NodeId): TypeId | null {
        design();
    }

    // [lld] Index open uses when the enclosing check commits. A prerequisite
    // [lld] can need a generic function before the driver's next queue drain.
    // [lld] A discarded trial leaves no owner index or demand.
    at(index: uint32): Request {
        design();
    }
    /** [lld] Record a declared check without asking for a result until there is a use. */
    pattern(this: mut<Calculations>, use: Request): void {
        design();
    }

    /** [lld] A predicate is identified by consuming owner and projected term.
     * Keep value requests in a separate space indexed by initializer site.
     * Roll back registrations, use paths and per-owner counts as one unit.
     */
    defer(this: mut<Calculations>, index: uint32): void {
        design();
    }
    deferred(owner: DeclarationId, position: uint32): Request | null {
        design();
    }
    // [lld] An inferred signature can expose a local computation before
    // [lld] instance discovery. Index the checked definition by template
    // [lld] and binder owner on commit. Never use it as a result key.
    definition(term: TypeId, owner: DeclarationId): NodeId | null {
        design();
    }
    hasDeferred(): boolean {
        design();
    }

    waiting(): boolean {
        design();
    }

    // [lld] Fit locations are diagnostic metadata outside the term identity.
    // [lld] Retain the location through partial projection. Withdraw entries
    // [lld] from a rejected trial with the requests. If distinct sites share
    // [lld] an open term, an unqualified projection cannot name either one.
    recordFit(this: mut<Calculations>, term: TypeId, site: Span): void {
        design();
    }

    fitSite(term: TypeId): Span | null {
        design();
    }

    mark(): CalculationMark {
        design();
    }

    rewind(this: mut<Calculations>, mark: CalculationMark): void {
        design();
    }

    next(this: mut<Calculations>): Request | null {
        design();
    }

    answer(term: TypeId): TypeId | null {
        design();
    }

    supply(this: mut<Calculations>, term: TypeId, value: TypeId): void {
        design();
    }
}

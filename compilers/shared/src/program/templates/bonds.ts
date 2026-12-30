import { subjectType } from "../../types/formation/bounds.js";
import { type BodyId, type InstanceId, InstanceKey } from "../../core/storage/key.js";
import { Id } from "../../base/identity/id.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { ThreadClaim } from "../../signatures/types/threads.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Span } from "../../source/span.js";
import { instanceOwner } from "../../verify/places/demands.js";
import type { Threads, ThreadTie } from "../../verify/obligations/threads.js";
import type { Demand } from "../applications/demand.js";
import { reliedMethods } from "../targets/reliances.js";
import type { Proof } from "./templates.js";
import { symbolic } from "../applications/translation.js";

// The definition calls this function.
class Link implements ImplicitlyCopyable {
    readonly caller: InstanceId;
    readonly callee: InstanceId;

    constructor(caller: InstanceId, callee: InstanceId) {
        this.caller = caller;
        this.callee = callee;
    }
}

// The definition is tied to its thread.
class Tie implements ImplicitlyCopyable {
    readonly body: InstanceId;
    readonly reason: ThreadTie;

    constructor(body: InstanceId, reason: ThreadTie) {
        this.body = body;
        this.reason = reason;
    }
}

// The body must be able to run in any thread.
class Want implements ImplicitlyCopyable {
    readonly site: Span;
    readonly body: BodyId;

    constructor(site: Span, body: BodyId) {
        this.site = site;
        this.body = body;
    }
}

// The part of the thread rule that no closed body has: the definitions of generic functions, and
// the demands of type arguments. A closed function answers for itself. A definition answers for all of its applications.
export class Bonds {
    private links: List<Link>;
    private ties: List<Tie>;
    private wants: List<Want>;
    // The number of the claims that have been answered.
    claimed: uint32;

    constructor() {
        this.links = createList<Link>();
        this.ties = createList<Tie>();
        this.wants = createList<Want>();
        this.claimed = 0;
    }

    // Null if the work is refused.
    private target(headers: Headers, demand: mut<Demand>, key: InstanceKey, reports: mut<Reports>): InstanceId | null {
        if (symbolic(demand.bindings, headers, key)) {
            return demand.reserveDefinition(headers, key.declaration(), reports);
        }
        return demand.reserve(key, reports);
    }

    define(
        this: mut<Bonds>,
        headers: Headers,
        demand: mut<Demand>,
        proof: Proof,
        position: uint32,
        reports: mut<Reports>,
    ): boolean {
        const caller = new Id<InstanceKey>(position);
        const reach = proof.reach(proof.root(demand.key(position).declaration()));
        const reason = reach.reason;
        if (reason !== null) {
            appendRow(this.ties, new Tie(caller, reason));
        }
        for (let i: uint32 = 0; i < reach.calls.count(); i += 1) {
            const callee = this.target(headers, demand, proof.shared.applications.at(reach.calls.at(i)), reports);
            if (callee === null) {
                return false;
            }
            appendRow(this.links, new Link(caller, callee));
        }
        return true;
    }

    worker(this: mut<Bonds>, site: Span, body: BodyId): void {
        appendRow(this.wants, new Want(site, body));
    }

    private want(
        this: mut<Bonds>,
        headers: Headers,
        demand: mut<Demand>,
        site: Span,
        key: InstanceKey,
        reports: mut<Reports>,
    ): boolean {
        const body = this.target(headers, demand, key, reports);
        if (body === null) {
            return false;
        }
        this.worker(site, body);
        return true;
    }

    private claim(
        this: mut<Bonds>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        claim: ThreadClaim,
        reports: mut<Reports>,
    ): boolean {
        if (headers.types().open(subjectType(claim.subject))) {
            const methods = headers.claimed(demand.bindings.syntax(), claim, reports);
            if (reports.stopped()) {
                return false;
            }
            for (let i: uint32 = 0; i < methods.count(); i += 1) {
                const body = demand.reserveDefinition(headers, methods.at(i), reports);
                if (body === null) {
                    return false;
                }
                this.worker(claim.site, body);
            }
            return true;
        }
        const start = demand.layouts.count();
        demand.layouts.include(headers, subjectType(claim.subject));
        if (!demand.settle(headers, start, claim.site, reports)) {
            return false;
        }
        const methods = reliedMethods(
            demand.bindings,
            headers,
            demand.layouts,
            subjectType(claim.subject),
            claim.capability.send,
        );
        for (let i: uint32 = 0; i < rowCount(methods); i += 1) {
            if (!this.want(headers, demand, claim.site, rowAt(methods, i), reports)) {
                return false;
            }
        }
        return true;
    }

    // Everything that the sources have asked for since the last call. False if the work is refused.
    collect(this: mut<Bonds>, headers: mut<Headers>, demand: mut<Demand>, reports: mut<Reports>): boolean {
        while (this.claimed < rowCount(headers.claims)) {
            const claim: ThreadClaim = rowAt(headers.claims, this.claimed);
            this.claimed += 1;
            if (!this.claim(headers, demand, claim, reports)) {
                return false;
            }
        }
        return true;
    }

    apply(threads: mut<Threads>): void {
        for (let i: uint32 = 0; i < rowCount(this.ties); i += 1) {
            const tie = rowAt(this.ties, i);
            threads.tie(instanceOwner(tie.body), tie.reason);
        }
        for (let i: uint32 = 0; i < rowCount(this.links); i += 1) {
            const link = rowAt(this.links, i);
            threads.call(instanceOwner(link.caller), link.callee);
        }
        for (let i: uint32 = 0; i < rowCount(this.wants); i += 1) {
            const want = rowAt(this.wants, i);
            threads.need(want.site, want.body);
        }
    }
}

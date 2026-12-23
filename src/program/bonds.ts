import { type BodyId, type InstanceId, InstanceKey } from "../core/key.js";
import { Id } from "../base/id.js";
import type { IdList } from "../base/id-list.js";
import type { Reports } from "../diagnostics/reports.js";
import type { ThreadClaim } from "../signatures/threads.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import type { Span } from "../source/span.js";
import { instanceOwner } from "../verify/demands.js";
import type { Threads } from "../verify/threads.js";
import type { Demand } from "./demand.js";
import { reliedMethods } from "./reliances.js";
import type { Proof, Templates } from "./templates.js";
import { symbolic } from "./translation.js";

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
    readonly reason: Span;

    constructor(body: InstanceId, reason: Span) {
        this.body = body;
        this.reason = reason;
    }
}

// The body must be able to run in any thread, or it is known already why it cannot.
class Want implements ImplicitlyCopyable {
    readonly site: Span;
    readonly body: InstanceId | Span;

    constructor(site: Span, body: InstanceId | Span) {
        this.site = site;
        this.body = body;
    }
}

// The part of the thread rule that no closed body has: the definitions of generic functions, the demands of templates and
// those of type arguments. A closed function answers for itself. A definition answers for all of its applications.
export class Bonds {
    private links: List<Link>;
    private ties: List<Tie>;
    private wants: List<Want>;
    private claimed: uint32;
    private proved: uint32;

    constructor() {
        this.links = createList<Link>();
        this.ties = createList<Tie>();
        this.wants = createList<Want>();
        this.claimed = 0;
        this.proved = 0;
    }

    // Null if the work is refused.
    private target(headers: Headers, demand: mut<Demand>, key: InstanceKey, reports: mut<Reports>): InstanceId | null {
        if (symbolic(demand.bindings, headers, key)) return demand.reserveDefinition(headers, key.declaration, reports);
        return demand.reserve(key, reports);
    }

    define(this: mut<Bonds>, headers: Headers, demand: mut<Demand>, proof: Proof, position: uint32, reports: mut<Reports>): boolean {
        const caller = new Id<InstanceKey>(position);
        const reach = proof.reach(proof.root(demand.key(position).declaration));
        const reason = reach.reason;
        if (reason !== null) appendRow(this.ties, new Tie(caller, reason));
        for (let i: uint32 = 0; i < reach.calls.count(); i += 1) {
            const callee = this.target(headers, demand, proof.shared.applications.at(reach.calls.at(i)), reports);
            if (callee === null) return false;
            appendRow(this.links, new Link(caller, callee));
        }
        return true;
    }

    private want(this: mut<Bonds>, headers: Headers, demand: mut<Demand>, site: Span, key: InstanceKey, reports: mut<Reports>): boolean {
        const body = this.target(headers, demand, key, reports);
        if (body === null) return false;
        appendRow(this.wants, new Want(site, body));
        return true;
    }

    private claim(this: mut<Bonds>, headers: mut<Headers>, demand: mut<Demand>, claim: ThreadClaim, reports: mut<Reports>): boolean {
        if (headers.types().open(claim.type)) {
            const methods = headers.claimed(demand.bindings.syntax(), claim, reports);
            if (reports.stopped()) return false;
            for (let i: uint32 = 0; i < methods.count(); i += 1) {
                const body = demand.reserveDefinition(headers, methods.at(i), reports);
                if (body === null) return false;
                appendRow(this.wants, new Want(claim.site, body));
            }
            return true;
        }
        const start = demand.layouts.count();
        demand.layouts.include(headers, claim.type);
        if (!demand.settle(headers, start, claim.site, reports)) return false;
        const methods = reliedMethods(demand.bindings, headers, demand.layouts, claim.type, claim.capability.send);
        for (let i: uint32 = 0; i < rowCount(methods); i += 1) {
            if (!this.want(headers, demand, claim.site, rowAt(methods, i), reports)) return false;
        }
        return true;
    }

    // A function that crosses a suspension of a template, or a method of a type that does.
    private crossing(this: mut<Bonds>, headers: Headers, demand: mut<Demand>, proof: Proof, position: uint32,
        reports: mut<Reports>): boolean {
        const site = proof.threads.needSite(position);
        const body: BodyId = proof.threads.needBody(position);
        if (is<Id<InstanceKey>>(body)) return this.want(headers, demand, site, proof.shared.applications.at(body), reports);
        const reach = proof.reach(body);
        const reason = reach.reason;
        if (reason !== null) appendRow(this.wants, new Want(site, reason));
        const calls: borrow<IdList<InstanceKey>> = reach.calls;
        for (let i: uint32 = 0; i < calls.count(); i += 1) {
            if (!this.want(headers, demand, site, proof.shared.applications.at(calls.at(i)), reports)) return false;
        }
        return true;
    }

    // Everything that the sources have asked for since the last call. False if the work is refused.
    collect(this: mut<Bonds>, headers: mut<Headers>, demand: mut<Demand>, templates: Templates, reports: mut<Reports>): boolean {
        while (this.claimed < rowCount(headers.claims)) {
            const claim: ThreadClaim = rowAt(headers.claims, this.claimed);
            this.claimed += 1;
            if (!this.claim(headers, demand, claim, reports)) return false;
        }
        while (this.proved < templates.count()) {
            const proof = templates.proof(this.proved);
            this.proved += 1;
            for (let i: uint32 = 0; i < proof.threads.needCount(); i += 1) {
                if (!this.crossing(headers, demand, proof, i, reports)) return false;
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
            const body = want.body;
            if (is<Id<InstanceKey>>(body)) threads.need(want.site, body);
            else threads.refuse(want.site, body);
        }
    }
}

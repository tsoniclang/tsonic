import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Body } from "../../core/bodies/body.js";
import { InterfaceBuild } from "../../core/operations/build.js";
import type { Constant } from "../../core/storage/constant.js";
import { SlotTarget } from "../../core/operations/call.js";
import { type BodyId, ClosureKey, DeliveryKey, type InstanceId } from "../../core/storage/key.js";
import type { OperationRow } from "../../core/operations/operation.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { Ways } from "../../core/bodies/ways.js";
import { issueDROP03, issueFINISH02 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { type Conversion, GroupCode } from "../../instances/template.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { Routine } from "../../syntax/nodes/declaration.js";
import { kindNominal } from "../../types/domains/domains.js";
import { askWays, Course } from "../../verify/effects/course.js";
import { type Demands, ownerOf } from "../../verify/places/demands.js";
import type { Effects } from "../../verify/effects/effects.js";
import type { Evidence } from "../../verify/state/evidence.js";
import { Handover } from "../../verify/releases/handover.js";
import { Misuse } from "../../verify/places/journal.js";
import { convert, received, Seen } from "../../verify/releases/retention.js";
import type { Threads } from "../../verify/obligations/threads.js";
import { verify } from "../../verify/checks/verify.js";
import { checkWays, waysOf } from "../../verify/checks/ways.js";
import type { Demand } from "../applications/demand.js";
import type { Facts, Group } from "../applications/pending.js";
import { generic } from "../applications/translation.js";
import { BodyEvidence } from "../applications/sites.js";

// The pairs whose class has to be finished. Behind the interface nobody could do that.
function hidden(facts: Facts): PairIndex {
    const demand: borrow<Demand> = facts.demand;
    let found = new PairIndex();
    for (let i: uint32 = 0; i < demand.deliveries.count(); i += 1) {
        const type = demand.deliveries.at(new Id<DeliveryKey>(i)).concrete;
        // An application asks this for the class of a type parameter.
        if (facts.headers.types().kind(type).same(kindNominal) && demand.layouts.owes(facts.headers, type)) {
            found.insert(i, 0, i);
        }
    }
    return move(found);
}

// What the template did not have comes from the type arguments, so a finding of an instance names its first request.
function traced(before: uint32, request: Span | null, reports: mut<Reports>): boolean {
    if (request === null || reports.findingCount() === before) {
        return true;
    }
    let sites = createList<Span>();
    appendRow(sites, request);
    return reports.attachRequests(before, move(sites));
}

// A cleanup method lets no error out. Nobody could catch it.
export function uncontained(demand: Demand, id: DeclarationId): Finding {
    const syntax = demand.bindings.syntax();
    const node = demand.bindings.definition(id);
    const data = syntax.production(node);
    if (!is<Routine>(data) || data.body === null) {
        throw new Error("Expected the block of a cleanup method");
    }
    return Finding.plain(issueDROP03, syntax.span(data.body.of(node)), demand.layouts.definition(id));
}

// False if the work is refused.
export function contained(demand: Demand, position: InstanceId, effects: Effects, reports: mut<Reports>): boolean {
    if (demand.key(position.position).made()) {
        return true;
    }
    const id = demand.at(position.position);
    return !demand.layouts.hooked(id) || !effects.written(position) || reports.report(uncontained(demand, id));
}

// Verifies a function together with its arrows. All share one graph of demands, which is solved after the last group.
export class Groups {
    private readonly facts: borrow<Facts, facts>;
    private readonly effects: borrow<Effects, effects>;
    private readonly hidden: PairIndex;

    constructor(facts: Facts, effects: Effects) {
        this.facts = facts;
        this.effects = effects;
        this.hidden = hidden(facts);
    }

    // An owned object goes behind an interface before it is finished.
    private conceal(body: Body, evidence: BodyEvidence, request: Span | null, demands: mut<Demands>): void {
        const demand: borrow<Demand> = this.facts.demand;
        for (let i: uint32 = 0; i < body.rows.operations.count(); i += 1) {
            const row = body.rows.operations.at(new Id<OperationRow>(i));
            const op = row.operation;
            if (!is<InterfaceBuild>(op) || !op.access.owned()) {
                continue;
            }
            if (this.hidden.lookup(op.delivery.position, 0) === null) {
                continue;
            }
            const type = demand.deliveries.at(op.delivery).concrete;
            const owner = this.facts.headers.types().nominalOwner(type);
            const own = this.facts.headers.requiresFinish(owner);
            const related = demand.span(own ? demand.deliveries.claim(op.delivery) : demand.bindings.nameNode(owner));
            demands.refuse(null, Misuse.plain(issueFINISH02, evidence.filled(row.origin), related), request);
        }
    }

    // Null after a finding or if the work is refused.
    check(
        input: owned<Group>,
        constants: Arena<Constant>,
        demands: mut<Demands>,
        threads: mut<Threads>,
        reports: mut<Reports>,
    ): GroupCode | null {
        let group = move(input);
        const demand: borrow<Demand> = this.facts.demand;
        const position = group.instance.position;
        const applied =
            !demand.symbolic &&
            !demand.key(position).made() &&
            generic(demand.bindings, this.facts.headers, demand.at(position));
        const request = applied ? demand.requested(position) : null;
        const count = rowCount(group.projected.bodies);
        const expected: borrow<List<Ways> | null> = group.projected.ways;
        if (expected !== null && rowCount(expected) !== count) {
            throw new Error("Wrong selected body count");
        }
        let codes = createList<Verified>();
        let ways = createList<Ways>();
        for (let i = count; i > 0; i -= 1) {
            const arrows: borrow<Uint32Vector | null> = group.projected.arrows;
            const id: BodyId =
                i === 1 ? group.instance : new Id<ClosureKey>(arrows === null ? group.first + i - 2 : arrows.at(i - 2));
            const evidence = new BodyEvidence(constants, this.facts.demand, this.facts.headers, id);
            if (this.hidden.count() !== 0) {
                this.conceal(rowAt(group.projected.bodies, i - 1), evidence, request, demands);
            }
            let handover = new Handover(ownerOf(id), demands, threads, request);
            const before = reports.findingCount();
            const code = verify(popRow(group.projected.bodies), this.effects, evidence, handover, reports);
            if (reports.stopped() || !traced(before, request, reports)) {
                return null;
            }
            if (code === null) {
                continue;
            }
            if (expected !== null && !checkWays(rowAt(expected, i - 1), code)) {
                throw new Error("Closed operation exceeds its template");
            }
            if (demand.symbolic) {
                const possible = waysOf(new Course(code.body, this.effects, evidence, askWays), reports);
                if (possible === null) {
                    return null;
                }
                appendRow(ways, move(possible));
            }
            appendRow(codes, move(code));
        }
        return rowCount(codes) === count ? new GroupCode(move(codes), move(ways)) : null;
    }

    // Declared functions that are used as values. No body builds them.
    convert(constants: Arena<Constant>, demands: mut<Demands>): void {
        // The questions about a function type do not depend on the body.
        const evidence = new BodyEvidence(constants, this.facts.demand, this.facts.headers, null);
        const conversions: borrow<List<Conversion>> = this.facts.demand.conversions;
        for (let i: uint32 = 0; i < rowCount(conversions); i += 1) {
            const row = rowAt(conversions, i);
            convert(demands, evidence, row.target, new Seen(row.type, row.type, null), row.site);
        }
        if (!this.facts.demand.symbolic) {
            this.supply(evidence, demands);
        }
    }

    // What a class shows through an interface is called like a function value. A template does not know its class.
    private supply(evidence: Evidence, demands: mut<Demands>): void {
        const demand: borrow<Demand> = this.facts.demand;
        for (let i: uint32 = 0; i < demand.deliveries.count(); i += 1) {
            const id = new Id<DeliveryKey>(i);
            const key = demand.deliveries.at(id);
            const claim = demand.deliveries.claim(id);
            const holds = evidence.loanCount(key.concrete) !== 0;
            const methods = demand.delivered(this.facts.headers, id);
            for (let slot: uint32 = 0; slot < methods.count(); slot += 1) {
                const seen = new Seen(demand.promises.signatureOfSlot(key.seen, slot), key.seen, new SlotTarget(slot));
                const method = methods.at(slot);
                convert(demands, evidence, method, seen, demand.span(claim));
                if (holds) {
                    received(demands, evidence, method, demand.span(claim));
                }
            }
        }
    }
}

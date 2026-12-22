import { legacyKind, formArrow, formArrowParameter, formMethod, formParameter } from "../syntax/legacy.js";
import { IdList } from "../base/id-list.js";
import { chargeAccess } from "../diagnostics/dimensions.js";
import { issueACCESS03, issueARROW02, issueSUSPEND03 } from "../diagnostics/codes.js";
import { actClosure, actFieldCopy, actFieldPlace, actFieldRead, actIndexCopy, actIndexPlace, actIndexRead } from "./action-kinds.js";
import type { CapturePlan } from "./environment.js";
import type { Span } from "../source/span.js";
import { editLast } from "../base/stack.js";
import { type NodeList } from "../syntax/node.js";
import { retainPrepared } from "./transport.js";
import { capturePlace } from "./captures.js";
import { Loans, Support } from "./loans.js";
import type { Place, Places } from "./places.js";
import type { Bindings } from "../names/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { type TypeId } from "../types/type-rows.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { move, Error, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import type { Split } from "./flow-facts.js";
import { type Access, addressAccess, evaluateAccess, moveAccess, mutAccess, ownedAccess, readAccess, storeAccess,
    transferAccess, Delivery, Operand, ProjectionId, Release, Result } from "./operands.js";
import type { Action } from "./action-columns.js";
import type { Actions } from "./operations.js";

export class Projection implements ImplicitlyCopyable {
    readonly field: DeclarationId | null;
    readonly indexed: boolean;
    readonly index: uint32 | null;
    readonly storage: TypeId;
    readonly outer: ProjectionId | null;
    readonly guards: Delivery | null;

    constructor(ops: Actions, step: Action, outer: ProjectionId | null, guards: Delivery | null) {
        this.field = step.kind.same(actFieldRead) || step.kind.same(actFieldCopy) || step.kind.same(actFieldPlace) ? ops.field.get(step).field : null;
        if (step.kind.same(actIndexRead) || step.kind.same(actIndexCopy) || step.kind.same(actIndexPlace)) {
            this.indexed = true;
            this.index = ops.index.get(step).index;
        } else {
            this.indexed = false;
            this.index = null;
        }
        this.storage = ops.storageOf(step);
        this.outer = outer;
        this.guards = guards;
    }
}

export class Grant implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly access: Access;
    readonly place: Place;
    readonly region: uint32 | null;

    constructor(site: NodeId, access: Access, place: Place, region: uint32 | null) {
        this.region = region;
        this.site = site;
        this.access = access;
        this.place = place;
    }

    overlaps(paths: Places, other: Place): boolean {
        if (this.access.same(addressAccess) && other.depth >= this.place.depth) return false;
        return paths.overlaps(this.place, other);
    }
}

export class Grants {
    private splits: List<Split> | null;
    private buffers: List<List<Grant>> | null;
    private projections: List<Projection> | null;
    private active: List<Grant>;
    private firstExclusive: uint32 | null;
    prepared: NodeList | null;

    constructor(suspension: boolean) {
        this.splits = null;
        this.buffers = null;
        this.projections = null;
        this.active = createList<Grant>();
        this.firstExclusive = null;
        this.prepared = suspension ? new IdList<Node>() : null;
    }

    start(this: mut<Grants>, writes: mut<Initialization>, node: NodeId): void {
        if (this.splits === null) this.splits = createList<Split>();
        appendRow(this.splits, writes.journal.split(node));
    }

    branch(this: mut<Grants>): mut<Split> {
        if (this.splits === null) throw new Error("Missing operand split");
        return editLast(this.splits);
    }

    joined(this: mut<Grants>): void {
        if (this.splits === null) throw new Error("Missing operand join");
        popRow(this.splits);
    }

    unwind(this: mut<Grants>, writes: mut<Initialization>, site: Span, reports: mut<Reports>): void {
        if (this.splits === null) return;
        while (rowCount(this.splits) !== 0) {
            const split = popRow(this.splits);
            writes.journal.restoreBoundary(split);
            if (!reports.stopped() && !writes.journal.rewind(split.mark, site, reports)) return;
        }
    }

    project(this: mut<Grants>, step: Projection): ProjectionId {
        if (this.projections === null) this.projections = createList<Projection>();
        const id = new ProjectionId(rowCount(this.projections));
        appendRow(this.projections, step);
        return id;
    }

    projection(id: ProjectionId): Projection {
        if (this.projections === null) throw new Error("Missing operand projection");
        return rowAt(this.projections, id.position);
    }

    begin(this: mut<Grants>, site: NodeId): Delivery {
        if (this.buffers === null) this.buffers = createList<List<Grant>>();
        const delivery = new Delivery(site, rowCount(this.buffers));
        appendRow(this.buffers, createList<Grant>());
        return delivery;
    }

    count(delivery: Delivery): uint32 {
        if (this.buffers === null) throw new Error("Missing grant delivery");
        return rowCount(rowAt(this.buffers, delivery.position));
    }

    private at(delivery: Delivery, index: uint32): Grant {
        if (this.buffers === null) throw new Error("Missing grant source");
        return rowAt(rowAt(this.buffers, delivery.position), index);
    }

    hold(this: mut<Grants>, delivery: Delivery, grant: Grant): void {
        if (this.buffers === null) throw new Error("Missing grant destination");
        appendRow(editRow(this.buffers, delivery.position), grant);
    }

    forward(this: mut<Grants>, from: Delivery, first: uint32, guard: Delivery, site: Span, reports: mut<Reports>): boolean {
        if (from.position === guard.position) throw new Error("Invalid grant forwarding");
        const end = this.count(from);
        if (!reports.admitWork(chargeAccess, end - first, site)) return false;
        for (let index = first; index < end; index += 1) {
            const grant = this.at(from, index);
            this.hold(guard, grant);
        }
        return true;
    }

    finish(this: mut<Grants>, delivery: Delivery): List<Grant> {
        if (this.buffers === null || rowCount(this.buffers) !== delivery.position + 1) throw new Error("Out-of-order delivery");
        return popRow(this.buffers);
    }

    suspend(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
        owner: DeclarationId, writes: Initialization, node: NodeId, reports: mut<Reports>): boolean {
        for (let index: uint32 = 0; index < rowCount(this.active); index += 1) {
            if (!reports.admitWork(chargeAccess, 1, syntax.span(node))) return false;
            const grant = rowAt(this.active, index);
            // Prepared owners are checked below as values, independently of their old slots.
            if (grant.region !== null || grant.access.transferred()) continue;
            reports.report(Finding.plain(issueSUSPEND03, syntax.span(node), syntax.span(grant.site)));
            return false;
        }
        if (this.prepared === null) return true;
        if (!reports.admitWork(chargeAccess, this.prepared.count(), syntax.span(node))) return false;
        for (let index: uint32 = 0; index < this.prepared.count(); index += 1) {
            if (!retainPrepared(syntax, bindings, headers, builder, owner, writes, node, this.prepared.at(index), reports)) return false;
        }
        return true;
    }

    deliver(this: mut<Grants>, delivery: Delivery): void {
        const grants = this.finish(delivery);
        for (let index: uint32 = 0; index < rowCount(grants); index += 1) {
            const grant = rowAt(grants, index);
            if (grant.access.same(mutAccess) && this.firstExclusive === null) this.firstExclusive = rowCount(this.active);
            appendRow(this.active, grant);
        }
    }

    selects(places: Places, result: Result, source: Support, syntax: Syntax, reports: mut<Reports>): boolean {
        const path = source.path;
        if (!result.access.value() || path === null || result.suffix === null) return true;
        if (!reports.admitWork(chargeAccess, path.fieldCount(), syntax.span(result.node))) return false;
        let index: uint32 = 0;
        let suffix: ProjectionId | null = result.suffix;
        while (suffix !== null && index < path.fieldCount()) {
            const step = this.projection(suffix);
            if (step.field === null) break;
            if (step.field.position !== places.supportField(path, index).position) return false;
            suffix = step.outer;
            index += 1;
        }
        return true;
    }

    complete(): void {
        if (this.buffers !== null && rowCount(this.buffers) !== 0) throw new Error("Undelivered grants");
        if (this.splits !== null && rowCount(this.splits) !== 0) throw new Error("Unjoined operand split");
    }

    untilReturn(): Release { return new Release(rowCount(this.active), this.prepared === null ? 0 : this.prepared.count()); }

    release(this: mut<Grants>, syntax: Syntax, writes: Initialization, task: Release, reports: mut<Reports>): boolean {
        const mark = task.mark;
        if (this.prepared !== null) this.prepared.truncate(task.prepared);
        while (rowCount(this.active) > mark) {
            const grant = popRow(this.active);
            if (!grant.access.same(addressAccess) && writes.loans !== null && writes.live() && grant.region === null
                && !writes.loans.require(syntax, writes, grant.place.root, syntax.span(grant.site), reports, grant.place, false)) return false;
        }
        if (this.firstExclusive !== null && mark <= this.firstExclusive) this.firstExclusive = null;
        return true;
    }

    acquire(this: mut<Grants>, syntax: Syntax, writes: mut<Initialization>, operand: Operand, place: Place, region: uint32 | null, reports: mut<Reports>): boolean {
        const site = syntax.span(operand.site);
        const exclusive = operand.access.exclusive();
        if (writes.loans !== null && writes.live() && region === null && !operand.access.same(addressAccess)
            && !Loans.touch(syntax, writes, place, operand.access, site, reports, null)) return false;
        const start: uint32 = exclusive ? 0 : this.firstExclusive ?? rowCount(this.active);
        for (let index = start; index < rowCount(this.active); index += 1) {
            if (!reports.admitWork(chargeAccess, 1, site)) return false;
            const prior = rowAt(this.active, index);
            if (prior.access.transferred() || (!exclusive && !prior.access.same(mutAccess))) continue;
            if (prior.place.root.position !== place.root.position) continue;
            if (prior.region === null ? region !== null : region === null || prior.region !== region) continue;
            const paths = writes.placeTable();
            const earlier = paths.prefix(prior.place).depth;
            const later = paths.prefix(place).depth;
            const distance = earlier < later ? later - earlier : earlier - later;
            if (!reports.admitWork(chargeAccess, distance, site)) return false;
            if (prior.overlaps(paths, place)) {
                reports.report(Finding.plain(issueACCESS03, site, syntax.span(prior.site)));
                return false;
            }
        }
        if (operand.access.same(moveAccess) || operand.access.same(storeAccess)) return true;
        if (operand.access.transferred() && (writes.loans === null || !writes.loans.carries(place.root))) return true;
        if (!operand.access.same(evaluateAccess)) {
            const grant = new Grant(operand.site, operand.access, place, region);
            if (operand.delivery !== null) this.hold(operand.delivery, grant);
            else {
                if (operand.access.same(mutAccess) && this.firstExclusive === null) this.firstExclusive = rowCount(this.active);
                appendRow(this.active, grant);
            }
        }
        return true;
    }
}

export function acquireEnvironment(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, writes: mut<Initialization>, held: mut<Grants>,
    task: Operand, arrow: NodeId, region: uint32 | null, reports: mut<Reports>): boolean {
    const closure = builder.action(arrow);
    if (closure === null || !closure.kind.same(actClosure)) throw new Error("Missing selected closure");
    const captures: borrow<CapturePlan | null> = builder.output.ops.closure.get(closure).captures;
    if (captures === null) return true;
    const count = captures.count();
    const writing = captures.writes;
    const moving = builder.output.ops.closure.get(closure).moving;
    const type = closure.type;
    const site = syntax.span(arrow);
    if (writing && (task.access.same(readAccess) || task.access.same(ownedAccess))) {
        reports.report(Finding.plain(issueARROW02, site, task.origin === null ? null : syntax.span(task.origin)));
        return false;
    }
    if (!reports.admitWork(chargeAccess, count, site)) return false;
    let sources = createList<Support>();
    for (let index: uint32 = 0; index < count; index += 1) {
        const capture = builder.captureAt(arrow, index);
        const place = capturePlace(syntax, builder, writes.places(), capture.root, capture.site, reports);
        if (place === null) return false;
        const access = moving ? moveAccess : capture.writes ? mutAccess : readAccess;
        const demand = new Operand(arrow, access, null, null, task.delivery, null, false);
        if (!held.acquire(syntax, writes, demand, place, region, reports)) return false;
        if (!moving) appendRow(sources, new Support(place, capture.site, false, capture.writes, null, false));
        else {
            const profile = builder.releases.profile(syntax, bindings, headers, builder.substitutions, place.storage, capture.site, reports);
            if (profile === null || reports.stopped()) return false;
            if (!profile.canCarry()) continue;
            const binding = writes.loans === null ? null : writes.loans.position(place.root);
            if (writes.loans !== null && binding !== null) {
                const loan = writes.loans.binding(binding);
                const selected = loan.filtered(writes, place, site, reports);
                if (reports.stopped()) return false;
                const retained: borrow<List<Support>> = selected ?? loan.sources;
                if (!reports.admitWork(chargeAccess, rowCount(retained), site)) return false;
                for (let position: uint32 = 0; position < rowCount(retained); position += 1) {
                    const support = rowAt(retained, position);
                    if (legacyKind(syntax, support.place.root).same(formArrow)) continue;
                    appendRow(sources, new Support(support.place, support.site, support.carried, support.exclusive,
                        null, profile.usesLoans || support.cleanup));
                }
            } else {
                const kind = legacyKind(syntax, place.root);
                if (writes.captured(place.root) || kind.same(formParameter) || kind.same(formArrowParameter) || kind.same(formMethod)) {
                    appendRow(sources, new Support(place, capture.site, true, capture.writes, null, profile.usesLoans));
                }
            }
        }
        if (reports.stopped()) return false;
    }
    if (region === null && writes.live() && rowCount(sources) !== 0) {
        Loans.bind(writes, arrow, writing, move(sources), arrow);
        if (moving && !task.access.same(evaluateAccess)) {
            const prepared = new Operand(arrow, transferAccess, null, null, task.delivery, null, false);
            const environment = writes.places().root(arrow, type);
            if (!held.acquire(syntax, writes, prepared, environment, region, reports)) return false;
        }
    }
    return true;
}

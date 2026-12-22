import { chargeAccess } from "../model/charges.js";
import { issueACCESS01, issueACCESS02, issueACCESS03, issueARROW02, issueBODY04, issueSUSPEND03 } from "../model/codes.js";
import { kindAbsence, kindApplication, kindCallable, kindNever, kindNominal, kindUnion, kindVariable } from "../model/type-kinds.js";
import { typeName } from "../model/type-names.js";
import { implicitCopy } from "../model/core.js";
import { actAndThen, actArithmetic, actAwait, actBindLocal, actBranch, actCheckOverflow, actClosure, actCoalesce,
    actCompound, actComptime, actConditional, actConditionalFieldWrite, actConditionalLocalWrite,
    actConditionalParameterWrite, actConstantRead, actConstruct, actDeclareLocal, actEqual, actExplicitCopy,
    actExplicitMove, actExternalCall, actFieldCopy, actFieldPlace, actFieldRead, actFixedArrayElements,
    actFixedArrayZero, actIndexCopy, actIndexPlace, actIndexRead, actInitializeField, actInitializeLocal,
    actInitializeParameter, actLocalRead, actMethodCall, actMoveClosure, actNotEqual, actOperatorCall,
    actOperatorUpdate, actOrElse, actParameterRead, actPayloadCopy, actPayloadPlace, actPayloadRead, actReceiver,
    actReplaceField, actReplaceIndex, actReplaceLocal, actReplaceParameter, actReplacePayload, actResourceCall,
    actValueCall, actYield } from "./action-kinds.js";
import type { CapturePlan } from "./environment.js";
import { formArrow, formArrowParameter, formAssign, formIf, formIndex, formMethod, formParameter } from "../syntax/forms.js";
import { valueMode } from "../types/origins.js";
import type { Span } from "../model/span.js";
import { editLast } from "../platform/stack.js";
import { NodeList } from "../model/id-lists.js";
import { retainPrepared } from "./transport.js";
import { recordHandoff } from "./retention.js";
import { capturePlace } from "./captures.js";
import { Loans, resultNeedsCopy, dependencies, exclusiveInvocation, Requirements, Support } from "./loans.js";
import type { Place, Places } from "./places.js";
import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { move, Error, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { supportsCopy } from "../types/relations.js";
import { writable } from "./members.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization, Split } from "./initialization.js";
import type { Handlers } from "./handlers.js";
import type { OperandExits } from "./operand-exits.js";
import { type Access, addressAccess, evaluateAccess, invokeAccess, moveAccess, mutAccess, ownedAccess, readAccess,
    storeAccess, transferAccess, acquireResult, acquireSelection, changeArm, completeExit, deliverGrants, joinArms,
    openArms, recordTransfer, releaseGrants, retainOperand, Delivery, Handoff, Operand, ProjectionId, Release, Result,
    Schedule, Selection } from "./operands.js";
import { selectedSignature, sourceDeclaration, type Action, type Actions } from "./operations.js";

class Projection implements ImplicitlyCopyable {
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

class Grant implements ImplicitlyCopyable {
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

class Grants {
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
        this.prepared = suspension ? new NodeList() : null;
    }

    start(this: mut<Grants>, writes: mut<Initialization>, node: NodeId): void {
        if (this.splits === null) this.splits = createList<Split>();
        appendRow(this.splits, writes.split(node));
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
            writes.restoreBoundary(split);
            if (!reports.stopped() && !writes.rewind(split.mark, site, reports)) return;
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
            reports.report(Finding.suspension(issueSUSPEND03, syntax.span(node), syntax.span(grant.site)));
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
            if (step.field.index() !== places.supportField(path, index).index()) return false;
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
            if (prior.place.root.index() !== place.root.index()) continue;
            if (prior.region === null ? region !== null : region === null || prior.region !== region) continue;
            const paths = writes.placeTable();
            const earlier = paths.prefix(prior.place).depth;
            const later = paths.prefix(place).depth;
            const distance = earlier < later ? later - earlier : earlier - later;
            if (!reports.admitWork(chargeAccess, distance, site)) return false;
            if (prior.overlaps(paths, place)) {
                reports.report(Finding.access(issueACCESS03, site, syntax.span(prior.site)));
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

function scheduleCall(ops: Actions, syntax: Syntax, bindings: Bindings, headers: Headers, pending: mut<Schedule>,
    node: NodeId, action: Action, signature: TypeId, suspension: boolean): void {
    const types = headers.types();
    const target = action.kind.same(actExternalCall) ? ops.externalCall.get(action).target.declaration
        : action.kind.same(actOperatorCall) || action.kind.same(actOperatorUpdate) ? null : sourceDeclaration(ops, action);
    const definition = target === null ? null : bindings.definition(target);
    for (let count = types.parameterCount(signature); count !== 0; count -= 1) {
        const slot = count - 1;
        const mode = types.parameterAccess(signature, slot);
        const exclusive = mode.mutable();
        if (suspension && !exclusive && count < types.parameterCount(signature)) pending.prepare(syntax.argument(node, slot));
        pending.operand(new Operand(syntax.argument(node, slot), exclusive ? mutAccess : mode.owned() ? ownedAccess : readAccess,
            exclusive ? types.parameterType(signature, slot) : null,
            exclusive && definition !== null ? syntax.parameter(definition, slot) : null, null, null, false));
    }
    if (action.kind.same(actMethodCall) && ops.methodCall.get(action).target.access !== null) {
        if (suspension && types.parameterCount(signature) !== 0) pending.prepare(ops.methodCall.get(action).target.base);
        pending.operand(new Operand(ops.methodCall.get(action).target.base,
            ops.methodCall.get(action).target.mutatesReceiver() ? mutAccess : ops.methodCall.get(action).target.takesReceiver() ? ownedAccess : readAccess, null,
            syntax.receiver(bindings.definition(ops.methodCall.get(action).target.declaration)), null, null, false));
    } else if (action.kind.same(actResourceCall)) {
        if (suspension && types.parameterCount(signature) !== 0) pending.prepare(ops.resourceCall.get(action).target.base);
        pending.operand(Operand.direct(ops.resourceCall.get(action).target.base, readAccess));
    } else if (action.kind.same(actValueCall)) {
        if (suspension && types.parameterCount(signature) !== 0) pending.prepare(syntax.child(node, 0));
        pending.operand(new Operand(syntax.child(node, 0), invokeAccess, null, node, null, null, false));
    }
}

function acquireEnvironment(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, writes: mut<Initialization>, held: mut<Grants>,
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
        reports.report(Finding.access(issueARROW02, site, task.origin === null ? null : syntax.span(task.origin)));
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
                    if (syntax.kind(support.place.root).same(formArrow)) continue;
                    appendRow(sources, new Support(support.place, support.site, support.carried, support.exclusive,
                        null, profile.usesLoans || support.cleanup));
                }
            } else {
                const kind = syntax.kind(place.root);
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

export function needsAccessCheck(ops: Actions, headers: Headers, action: Action): boolean {
    if (action.kind.same(actAwait) || action.kind.same(actYield) || action.kind.same(actValueCall)) return true;
    if (action.kind.same(actExplicitMove)) return ops.explicitMove.get(action).live;
    if (action.kind.same(actParameterRead) || action.kind.same(actLocalRead)) return headers.types().kind(action.type).same(kindCallable);
    if (action.kind.same(actOperatorUpdate) || action.kind.same(actCompound)
        || (action.kind.same(actMethodCall) && (ops.methodCall.get(action).target.mutatesReceiver() || ops.methodCall.get(action).target.takesReceiver()))) return true;
    const signature = selectedSignature(ops, action);
    return signature !== null && headers.types().hasNonReadInput(signature);
}

export function checkAccess(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, owner: DeclarationId,
    builder: mut<BodyBuilder>, writes: mut<Initialization>, handlers: mut<Handlers>, root: NodeId, inactive: PairIndex | null,
    reports: mut<Reports>, exits: mut<OperandExits | null>): boolean {
    let held = new Grants(exits !== null && exits.suspends());
    const valid = orderedAccess(syntax, bindings, headers, owner, builder, writes, handlers, root, inactive, reports, held, exits);
    if (valid) held.complete();
    else held.unwind(writes, syntax.span(root), reports);
    return valid;
}

function orderedAccess(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, owner: DeclarationId,
    builder: mut<BodyBuilder>, writes: mut<Initialization>, handlers: mut<Handlers>, root: NodeId, inactive: PairIndex | null,
    reports: mut<Reports>, held: mut<Grants>, exits: mut<OperandExits | null>): boolean {
    const mark = writes.mark();
    const suspension = held.prepared !== null;
    const definition = bindings.definition(owner);
    let pending = new Schedule();
    pending.operand(Operand.direct(root, evaluateAccess));
    while (true) {
        const point = pending.next();
        if (point === null) break;
        if (point.same(completeExit)) {
            const task = pending.takeExit();
            if (task.close && !held.suspend(syntax, bindings, headers, builder, owner, writes, task.node, reports)) return false;
            if (!task.complete(syntax, builder, writes, handlers, mark, reports)) return false;
            continue;
        }
        if (point.same(openArms) || point.same(changeArm) || point.same(joinArms)) {
            const branch = pending.branch();
            if (point.same(openArms)) held.start(writes, branch.node);
            else if (point.same(changeArm)) {
                if (!writes.alternate(held.branch(), branch.left, syntax.span(branch.node), reports)) return false;
            } else {
                if (!writes.join(held.branch(), branch.left, branch.right, headers.editTypes(), syntax.span(branch.node), reports)) return false;
                held.joined();
            }
            continue;
        }
        if (point.same(retainOperand)) {
            const node = pending.takePrepared();
            if ((inactive === null || inactive.lookup(node.index(), 0) === null) && held.prepared !== null) held.prepared.append(node);
            continue;
        }
        if (point.same(recordTransfer)) {
            const task = pending.takeHandoff();
            if (!recordHandoff(syntax, bindings, headers, builder, owner, writes, task.node, task.signature, reports)) return false;
            continue;
        }
        if (point.same(releaseGrants)) {
            if (!held.release(syntax, writes, pending.takeRelease(), reports)) return false;
            continue;
        }
        if (point.same(acquireResult)) {
            const task = pending.takeResult();
            const sources = dependencies(syntax, bindings, owner, headers, builder, writes,
                task.node, task.type, reports, Requirements.operand(task.access));
            if (sources === null) return false;
            const region = inactive === null ? null : inactive.lookup(task.node.index(), 0);
            // The formal origins are alternatives. Validate them against preceding
            // operands together, then protect them through each pending index.
            const result = task.delivery ?? held.begin(task.node);
            const first = held.count(result);
            if (!reports.admitWork(chargeAccess, rowCount(sources), syntax.span(task.node))) return false;
            for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
                const source = rowAt(sources, index);
                if (source.carried || !held.selects(writes.placeTable(), task, source, syntax, reports)) {
                    if (reports.stopped()) return false;
                    continue;
                }
                const exclusive = task.access.value() ? source.exclusive : task.access.mutable();
                const mode = exclusive ? mutAccess : readAccess;
                const demand = new Operand(task.node, mode, null, null, result, null, false);
                if (!held.acquire(syntax, writes, demand, source.place, region, reports)) return false;
            }
            let suffix = task.suffix;
            while (suffix !== null) {
                if (!reports.admitWork(chargeAccess, 1, syntax.span(task.node))) return false;
                const step = held.projection(suffix);
                suffix = step.outer;
                if (step.guards !== null && !held.forward(result, first, step.guards, syntax.span(task.node), reports)) return false;
            }
            if (task.delivery === null) held.finish(result);
            continue;
        }
        if (point.same(acquireSelection)) {
            const task = pending.takeSelection();
            const place = writes.placeTable().at(task.place);
            if (!held.acquire(syntax, writes, task.operand, place, task.region, reports)) return false;
            continue;
        }
        if (point.same(deliverGrants)) {
            const delivery = pending.takeDelivery();
            if (!reports.admitWork(chargeAccess, held.count(delivery), syntax.span(delivery.site))) return false;
            held.deliver(delivery);
            continue;
        }
        let task = pending.takeOperand();
        const site = syntax.span(task.site);
        if (!reports.admitWork(chargeAccess, 1, site)) return false;
        const supplied = builder.delivered(syntax, task.site);
        const original = builder.action(supplied);
        if (original === null) return false;
        if (task.presentOnly && headers.types().kind(original.type).same(kindAbsence)) {
            task = Operand.direct(task.site, evaluateAccess);
        }
        const movedLiteral = original.kind.same(actMoveClosure);
        let node = movedLiteral ? syntax.ungroup(syntax.argument(supplied, 0)) : supplied;
        const selected: Action | null = movedLiteral ? builder.action(node) : original;
        if (selected === null || (movedLiteral && !selected.kind.same(actClosure))) throw new Error("Expected moved literal");
        const literal = selected.kind.same(actClosure);
        if ((task.access.same(invokeAccess) && !selected.kind.same(actConditional) && !selected.kind.same(actCoalesce))
            || ((task.access.same(readAccess) || task.access.same(ownedAccess))
            && headers.types().kind(selected.type).same(kindCallable))) {
            const moved = selected.kind.same(actExplicitMove) ? syntax.argument(node, 0) : null;
            const input: Action | null = moved === null ? selected : builder.action(builder.delivered(syntax, moved));
            if (input === null) throw new Error("Missing moved callable");
            const exclusive = exclusiveInvocation(builder.output.ops, syntax, bindings, headers, writes, definition, input, site, reports);
            if (reports.stopped()) return false;
            if (task.access.same(invokeAccess)) {
                if (task.origin === null) throw new Error("Missing callable value invocation");
                builder.recordInvocation(task.origin, exclusive ? node : null);
                task = new Operand(task.site, moved !== null ? transferAccess : exclusive ? mutAccess : readAccess, null, null, task.delivery,
                    null, false);
            } else if (exclusive) {
                reports.report(Finding.access(issueARROW02, site, syntax.span(input.kind.same(actLocalRead) ? builder.output.ops.local.get(input).local : node)));
                return false;
            }
        }
        if (literal) {
            if (!acquireEnvironment(syntax, bindings, headers, builder, writes, held, task, node,
                inactive === null ? null : inactive.lookup(node.index(), 0), reports)) return false;
            continue;
        }
        const operand = builder.action(node);
        if (operand === null) throw new Error("Missing selected operand");
        let place = writes.locate(builder.output.ops, syntax, definition, operand);
        const type = operand.type;
        const choice = operand.kind.same(actConditional) || operand.kind.same(actCoalesce);
        const opensDelivery = choice || operand.kind.same(actPayloadRead) || operand.kind.same(actFieldRead) || operand.kind.same(actIndexRead)
            || operand.kind.same(actFieldPlace) || operand.kind.same(actIndexPlace) || operand.kind.same(actPayloadPlace);
        let suffix = task.suffix;
        if (task.access.same(ownedAccess)) {
            const copy = resultNeedsCopy(builder.output.ops, syntax, headers, node, operand, reports);
            if (copy === null) return false;
            if (copy) builder.copyResult(node);
            else if (operand.kind.same(actParameterRead) || operand.kind.same(actLocalRead) || operand.kind.same(actConstantRead)
                || operand.kind.same(actPayloadRead) || operand.kind.same(actFieldRead) || operand.kind.same(actIndexRead) || operand.kind.same(actReceiver)) {
                if (!supportsCopy(headers.types(), type, implicitCopy, reports, site)) {
                    if (reports.stopped()) return false;
                    const source = operand.kind.same(actLocalRead) ? syntax.child(builder.output.ops.local.get(operand).local, 0)
                        : operand.kind.same(actParameterRead) ? syntax.parameter(definition, builder.output.ops.parameter.get(operand).parameter)
                        : operand.kind.same(actFieldRead) ? bindings.nameNode(builder.output.ops.field.get(operand).field)
                        : operand.kind.same(actConstantRead) ? bindings.nameNode(builder.output.ops.constantRead.get(operand).declaration)
                        : operand.kind.same(actIndexRead) || operand.kind.same(actPayloadRead) ? syntax.child(node, 0)
                        : syntax.receiver(definition) ?? definition;
                    reports.report(Finding.mismatch(issueBODY04, site, syntax.span(source), "ImplicitlyCopyable",
                        typeName(headers.types().kind(type))));
                    return false;
                }
                builder.copyInput(node);
            }
        }
        // A copied scalar projected from a view ends its demand at
        // acquisition. The other fields' loans do not travel with it.
        if (task.access.same(ownedAccess) && !choice) {
            const profile = builder.releases.profile(syntax, bindings, headers, builder.substitutions, type, node, reports);
            if (profile === null) return false;
            if (!profile.canCarry()) task = new Operand(task.site, evaluateAccess, null, null, null, suffix, task.presentOnly);
        }
        if (reports.stopped()) return false;
        if (task.access.same(mutAccess)) {
            const related = task.origin === null ? null : syntax.span(task.origin);
            if (place !== null && !reports.admitWork(chargeAccess, place.depth, site)) return false;
            if (!writable(syntax, bindings, headers, owner, builder, node)) {
                reports.report(Finding.access(issueACCESS01, site, related));
                return false;
            }
            const required = task.required ?? type;
            if (required.index() !== (place === null ? type : place.storage).index()) {
                const kind = headers.types().kind(type);
                if (required.index() !== type.index() || kind.same(kindAbsence) || kind.same(kindUnion)
                    || kind.same(kindVariable) || kind.same(kindApplication) || kind.same(kindNever)) {
                    reports.report(Finding.access(issueACCESS02, site, related));
                    return false;
                }
                builder.takePayload(task.site);
            }
        }

        // Reaching a grant projection still executes its call. A delayed
        // store uses the address already held by the assignment.
        if (place !== null && place.grant !== null) {
            if (task.access.same(storeAccess)) continue;
            place = null;
        }
        if (place !== null) {
            const region = inactive === null ? null : inactive.lookup(node.index(), 0);
            const indexed = place.indexed;
            while (suffix !== null) {
                if (!reports.admitWork(chargeAccess, 1, site)) return false;
                const step = held.projection(suffix);
                if (step.indexed) place = writes.places().element(place, step.index, step.storage);
                else if (step.field !== null) place = writes.places().project(place, step.field, step.storage);
                else place = writes.places().payload(place, step.storage);
                if (step.guards !== null) held.hold(step.guards, new Grant(task.site, addressAccess, place, region));
                suffix = step.outer;
            }
            if (!indexed || task.access.same(storeAccess)) {
                if (!held.acquire(syntax, writes, task, place, region, reports)) return false;
                continue;
            }
            pending.select(new Selection(task, place.id, region));
            pending.release(held.untilReturn());
            if (!held.acquire(syntax, writes, Operand.direct(task.site, addressAccess), place, region, reports)) return false;
        }
        let delivery = task.delivery;
        let guards: Delivery | null = null;
        if (place === null && delivery === null && (task.access.same(readAccess) || task.access.same(addressAccess) || task.access.same(mutAccess))
            && opensDelivery) {
            delivery = held.begin(task.site);
            pending.deliver(delivery);
        }
        while (true) {
            const step = builder.action(node);
            if (step === null) return false;
            if (!step.kind.same(actPayloadRead) && !step.kind.same(actPayloadPlace) && !step.kind.same(actPayloadCopy)
                && !step.kind.same(actFieldRead) && !step.kind.same(actFieldPlace) && !step.kind.same(actFieldCopy)
                && !step.kind.same(actIndexRead) && !step.kind.same(actIndexPlace) && !step.kind.same(actIndexCopy)) break;
            if (!reports.admitWork(chargeAccess, 1, site)) return false;
            let protect: Delivery | null = null;
            if (syntax.kind(node).same(formIndex)) {
                const fault = exits === null ? null : exits.take(node, false);
                if (fault !== null) pending.exit(move(fault));
                if (place === null && guards === null) {
                    guards = held.begin(task.site);
                    protect = guards;
                    pending.release(held.untilReturn());
                }
                pending.operand(Operand.direct(syntax.child(node, 1), evaluateAccess));
            }
            if (place === null) suffix = held.project(new Projection(builder.output.ops, step, suffix, protect));
            node = builder.delivered(syntax, syntax.child(node, 0));
        }

        if (place !== null) continue;
        const action = builder.action(node);
        if (action === null) throw new Error("Missing projection base");
        if (guards !== null) pending.deliver(guards);
        if (action.kind.same(actBranch)) {
            const test = syntax.kind(node).same(formIf) ? syntax.child(node, 0) : syntax.loopTest(node);
            if (test !== null) {
                if (!reports.admitWork(chargeAccess, 1, site)) return false;
                pending.operand(Operand.direct(test, evaluateAccess));
            }
            continue;
        }
        const count = syntax.childCount(node);
        if (!reports.admitWork(chargeAccess, count, site)) return false;
        const signature = action.kind.same(actOperatorUpdate) ? null : selectedSignature(builder.output.ops, action);
        if (exits !== null && signature === null) {
            const fault = exits.take(node, false);
            if (fault !== null) pending.exit(move(fault));
        }
        if (exits !== null && (action.kind.same(actAwait) || action.kind.same(actYield))) {
            const close = exits.take(node, true);
            if (close !== null) pending.exit(move(close));
        }
        if (action.kind.same(actConditional) || action.kind.same(actCoalesce) || action.kind.same(actAndThen) || action.kind.same(actOrElse)) {
            const logical = action.kind.same(actAndThen) || action.kind.same(actOrElse);
            const access = logical ? evaluateAccess : task.access.same(invokeAccess) ? invokeAccess
                : task.access.same(ownedAccess) && suffix === null ? ownedAccess : delivery !== null ? readAccess : evaluateAccess;
            const invocation = access.same(invokeAccess) ? task.origin : null;
            // Owners can carry grants from either arm. Publish the alternatives together.
            if (delivery === null) {
                let required = headers.types().kind(action.type).same(kindCallable);
                if (!required && access.same(ownedAccess)) {
                    const profile = builder.releases.profile(syntax, bindings, headers, builder.substitutions, action.type, node, reports);
                    if (profile === null) return false;
                    required = profile.canCarry();
                }
                if (required) {
                    delivery = held.begin(task.site);
                    pending.deliver(delivery);
                }
            }
            const left = new Operand(syntax.child(node, count - 2), access, null, invocation, delivery, suffix,
                task.presentOnly || action.kind.same(actCoalesce));
            const right = new Operand(syntax.child(node, count - 1), access, null, invocation, delivery, suffix, task.presentOnly);
            const ternary = action.kind.same(actConditional);
            if (writes.loans !== null) {
                pending.arms(node, builder.output.ops.outcomeOf(action), left, right, ternary);
            } else {
                pending.operand(right);
                pending.operand(left);
            }
            if (ternary) pending.operand(Operand.direct(syntax.child(node, 0), evaluateAccess));
        } else if (count === 2 && (action.kind.same(actArithmetic) || action.kind.same(actEqual) || action.kind.same(actNotEqual))) {
            const first = syntax.child(node, 0);
            const second = syntax.child(node, 1);
            const left = builder.action(first);
            const right = builder.action(second);
            if (left === null || right === null) throw new Error("Missing binary operand");
            const identity = !action.kind.same(actArithmetic) && headers.types().kind(left.type).same(kindNominal)
                && left.type.index() === right.type.index();
            if (suspension || identity) pending.release(held.untilReturn());
            pending.operand(Operand.direct(second, evaluateAccess));
            if (suspension) pending.prepare(first);
            pending.operand(Operand.direct(first, identity ? readAccess : evaluateAccess));
        } else if (action.kind.same(actExplicitMove)) {
            if (builder.output.ops.explicitMove.get(action).live) pending.operand(new Operand(syntax.argument(node, 0),
                task.access.same(evaluateAccess) ? moveAccess : transferAccess, null, null, delivery, suffix, false));
        } else if (signature !== null || action.kind.same(actFixedArrayElements)) {
            let access = valueMode;
            let carries = false;
            if (signature !== null) {
                const binding = headers.types().resultBinding(signature);
                access = binding.access;
                carries = !access.value() || binding.count() !== 0;
            }
            const supplied = task.access.same(readAccess) || task.access.same(mutAccess) || task.access.same(ownedAccess);
            if (!carries && (action.kind.same(actExplicitCopy) || action.kind.same(actFixedArrayElements))) {
                const profile = builder.releases.profile(syntax, bindings, headers, builder.substitutions, action.type, node, reports);
                if (profile === null) return false;
                carries = profile.canCarry();
            }
            if (reports.stopped()) return false;
            if (carries && (suffix !== null || supplied)) {
                if (delivery === null && supplied) {
                    delivery = held.begin(task.site);
                    pending.deliver(delivery);
                }
                pending.result(new Result(node, action.type, access, delivery, suffix));
            }
            pending.release(held.untilReturn());
            if (signature === null) {
                for (let index = count; index > 1; index -= 1) {
                    const element = syntax.child(node, index - 1);
                    if (suspension && index < count) pending.prepare(element);
                    pending.operand(Operand.direct(element, ownedAccess));
                }
                continue;
            }
            if (exits !== null) {
                const fault = exits.take(node, false);
                if (fault !== null) pending.exit(move(fault));
            }
            if (writes.live() && (inactive === null || inactive.lookup(node.index(), 0) === null)
                && (headers.types().hasNonReadInput(signature) || (action.kind.same(actMethodCall) && builder.output.ops.methodCall.get(action).target.takesReceiver()))) {
                pending.handoff(new Handoff(node, signature));
            }
            scheduleCall(builder.output.ops, syntax, bindings, headers, pending, node, action, signature, suspension);
        } else if (action.kind.same(actOperatorUpdate) || action.kind.same(actCompound) || action.kind.same(actReplacePayload) || action.kind.same(actReplaceIndex) || action.kind.same(actReplaceField) || action.kind.same(actInitializeField) || action.kind.same(actConditionalFieldWrite)) {
            pending.release(held.untilReturn());
            if (writes.loans !== null && !action.kind.same(actCompound) && !action.kind.same(actOperatorUpdate)) {
                pending.operand(Operand.direct(syntax.child(node, 0), storeAccess));
            }
            pending.operand(Operand.direct(syntax.child(node, 1), evaluateAccess));
            pending.operand(Operand.direct(syntax.child(node, 0), action.kind.same(actCompound) || action.kind.same(actOperatorUpdate) ? mutAccess : addressAccess));
        } else if (!action.kind.same(actDeclareLocal) && !action.kind.same(actConstruct) && !action.kind.same(actComptime) && !action.kind.same(actFixedArrayZero)) {
            const start: uint32 = action.kind.same(actBindLocal) ? count - 1
                : action.kind.same(actConditionalLocalWrite) || action.kind.same(actReplaceLocal) || action.kind.same(actInitializeLocal)
                    || action.kind.same(actReplaceParameter) || action.kind.same(actInitializeParameter) || action.kind.same(actConditionalParameterWrite)
                    || action.kind.same(actCheckOverflow) ? 1 : 0;
            if (writes.loans !== null && start === 1 && syntax.kind(node).same(formAssign)) {
                pending.operand(Operand.direct(syntax.child(node, 0), storeAccess));
            }
            for (let index = count; index > start; index -= 1) {
                pending.operand(Operand.direct(syntax.child(node, index - 1), evaluateAccess));
            }
        }
    }
    return true;
}

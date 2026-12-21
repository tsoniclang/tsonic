import type { Span } from "../model/span.js";
import { editLast } from "../platform/stack.js";
import { NodeList } from "../model/id-lists.js";
import { retainPrepared } from "./transport.js";
import { recordHandoff } from "./retention.js";
import { capturePlace } from "./captures.js";
import { canCarry, checkResultUse, dependencies, exclusiveInvocation, Support } from "./loans.js";
import type { Place, Places } from "./places.js";
import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { ResultAccess } from "../types/origins.js";
import { supportsCopy } from "../types/relations.js";
import { writable } from "./members.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization, Split } from "./initialization.js";
import type { Handlers } from "./handlers.js";
import type { OperandExit, OperandExits } from "./operand-exits.js";
import { type Action, type BranchOutcome, type Closure, type FieldSelection, type IndexSelection, type PayloadSelection, selectedSignature } from "./operations.js";

class Access implements ImplicitlyCopyable {
    private readonly mode: uint32;

    constructor(mode: uint32) {
        if (mode > 8) throw new Error("Unknown operand access");
        this.mode = mode;
    }

    same(other: Access): boolean { return this.mode === other.mode; }
    exclusive(): boolean {
        return this.same(transferAccess) || this.same(mutAccess) || this.same(moveAccess) || this.same(storeAccess);
    }
    transferred(): boolean { return this.same(transferAccess) || this.same(ownedAccess); }
}

const invokeAccess = new Access(0);
const evaluateAccess = new Access(1);
const readAccess = new Access(2);
const mutAccess = new Access(3);
const ownedAccess = new Access(4);
const moveAccess = new Access(5);
const transferAccess = new Access(6);
const addressAccess = new Access(7);
const storeAccess = new Access(8);

class ProjectionId implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) { this.position = position; }
}

class Projection implements ImplicitlyCopyable {
    readonly field: DeclarationId | null;
    readonly indexed: boolean;
    readonly index: uint32 | null;
    readonly storage: TypeId;
    readonly outer: ProjectionId | null;
    readonly guards: Delivery | null;

    constructor(step: FieldSelection | IndexSelection | PayloadSelection, outer: ProjectionId | null, guards: Delivery | null) {
        this.field = step.kind === "FieldRead" || step.kind === "FieldCopy" || step.kind === "FieldPlace" ? step.field : null;
        if (step.kind === "IndexRead" || step.kind === "IndexCopy" || step.kind === "IndexPlace") {
            this.indexed = true;
            this.index = step.index;
        } else {
            this.indexed = false;
            this.index = null;
        }
        this.storage = step.storage;
        this.outer = outer;
        this.guards = guards;
    }
}

class Delivery implements ImplicitlyCopyable {
    readonly kind: "Delivery";
    readonly site: NodeId;
    readonly position: uint32;

    constructor(site: NodeId, position: uint32) {
        this.kind = "Delivery";
        this.position = position;
        this.site = site;
    }
}

class Operand implements ImplicitlyCopyable {
    readonly kind: "Operand";
    readonly site: NodeId;
    readonly access: Access;
    readonly required: TypeId | null;
    readonly origin: NodeId | null;
    readonly delivery: Delivery | null;
    readonly suffix: ProjectionId | null;
    readonly presentOnly: boolean;

    constructor(site: NodeId, access: Access, required: TypeId | null, origin: NodeId | null,
        delivery: Delivery | null, suffix: ProjectionId | null, presentOnly: boolean) {
        this.kind = "Operand";
        this.presentOnly = presentOnly;
        this.delivery = delivery;
        this.suffix = suffix;
        this.site = site;
        this.access = access;
        this.required = required;
        this.origin = origin;
    }

    static direct(site: NodeId, access: Access): Operand {
        return new Operand(site, access, null, null, null, null, false);
    }
}

class Release {
    readonly kind: "Release";
    readonly mark: uint32;

    readonly prepared: uint32;

    constructor(mark: uint32, prepared: uint32) {
        this.kind = "Release";
        this.mark = mark;
        this.prepared = prepared;
    }
}

class Selection {
    readonly kind: "Selection";
    readonly operand: Operand;
    readonly place: Place;
    readonly region: uint32 | null;

    constructor(operand: Operand, place: Place, region: uint32 | null) {
        this.kind = "Selection";
        this.operand = operand;
        this.place = place;
        this.region = region;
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
        if (!reports.admitWork("access", end - first, site)) return false;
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

    suspend(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
        owner: DeclarationId, writes: Initialization, node: NodeId, reports: mut<Reports>): boolean {
        for (let index: uint32 = 0; index < rowCount(this.active); index += 1) {
            if (!reports.admitWork("access", 1, syntax.span(node))) return false;
            const grant = rowAt(this.active, index);
            // Prepared owners are checked below as values, independently of their old slots.
            if (grant.region !== null || grant.access.transferred()) continue;
            reports.report(Finding.suspension("SUSPEND03", syntax.span(node), syntax.span(grant.site)));
            return false;
        }
        if (this.prepared === null) return true;
        if (!reports.admitWork("access", this.prepared.count(), syntax.span(node))) return false;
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
                && !writes.loans.require(syntax, writes, grant.place.root, syntax.span(grant.site), reports, grant.place,
                    "Value")) return false;
        }
        if (this.firstExclusive !== null && mark <= this.firstExclusive) this.firstExclusive = null;
        return true;
    }

    acquire(this: mut<Grants>, syntax: Syntax, writes: mut<Initialization>, operand: Operand, place: Place, region: uint32 | null, reports: mut<Reports>): boolean {
        const site = syntax.span(operand.site);
        const exclusive = operand.access.exclusive();
        if (writes.loans !== null && writes.live() && region === null && !operand.access.same(addressAccess)
            && !writes.loans.touch(syntax, writes, place,
                operand.access.same(storeAccess) ? "Store" : exclusive ? "Mut" : "Read", site, reports, "Value")) return false;
        const start = exclusive ? 0 : this.firstExclusive ?? rowCount(this.active);
        for (let index = start; index < rowCount(this.active); index += 1) {
            if (!reports.admitWork("access", 1, site)) return false;
            const prior = rowAt(this.active, index);
            if (prior.access.transferred() || (!exclusive && !prior.access.same(mutAccess))) continue;
            if (prior.region !== region || prior.place.root.index() !== place.root.index()) continue;
            const paths = writes.placeTable();
            const earlier = paths.prefix(prior.place).depth;
            const later = paths.prefix(place).depth;
            const distance = earlier < later ? later - earlier : earlier - later;
            if (!reports.admitWork("access", distance, site)) return false;
            if (prior.overlaps(paths, place)) {
                reports.report(Finding.access("ACCESS03", site, syntax.span(prior.site)));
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

class Result {
    readonly kind: "Result";
    readonly node: NodeId;
    readonly type: TypeId;
    readonly access: ResultAccess;
    readonly delivery: Delivery | null;
    readonly suffix: ProjectionId | null;

    constructor(node: NodeId, type: TypeId, access: ResultAccess, delivery: Delivery | null, suffix: ProjectionId | null) {
        this.kind = "Result";
        this.node = node;
        this.type = type;
        this.access = access;
        this.delivery = delivery;
        this.suffix = suffix;
    }

    selects(held: Grants, source: Support, syntax: Syntax, reports: mut<Reports>): boolean {
        const path = source.path;
        if (this.access !== "Value" || path === null || this.suffix === null) return true;
        if (!reports.admitWork("access", path.fieldCount(), syntax.span(this.node))) return false;
        let index: uint32 = 0;
        let suffix: ProjectionId | null = this.suffix;
        while (suffix !== null && index < path.fieldCount()) {
            const step = held.projection(suffix);
            if (step.field === null) break;
            if (step.field.index() !== path.field(index).index()) return false;
            suffix = step.outer;
            index += 1;
        }
        return true;
    }
}

class Handoff {
    readonly kind: "Handoff";
    readonly node: NodeId;
    readonly signature: TypeId;

    constructor(node: NodeId, signature: TypeId) {
        this.kind = "Handoff";
        this.node = node;
        this.signature = signature;
    }
}

class Prepared {
    readonly kind: "Prepared";
    readonly node: NodeId;

    constructor(node: NodeId) {
        this.kind = "Prepared";
        this.node = node;
    }
}

class Arms {
    readonly kind: "Arms";
    readonly node: NodeId;
    readonly outcome: BranchOutcome;
    readonly left: Operand | null;
    readonly right: Operand;
    started: boolean;
    second: boolean;

    constructor(node: NodeId, outcome: BranchOutcome, left: Operand | null, right: Operand) {
        this.kind = "Arms";
        this.started = false;
        this.second = false;
        this.node = node;
        this.outcome = outcome;
        this.left = left;
        this.right = right;
    }
}

type Task = Operand | Release | Delivery | Selection | Result | Handoff | Prepared | Arms | OperandExit;

function scheduleCall(syntax: Syntax, bindings: Bindings, headers: Headers, pending: mut<List<Task>>,
    node: NodeId, action: Action, signature: TypeId, suspension: boolean): void {
    const types = headers.types();
    const target = action.kind === "SourceCall" || action.kind === "ExternalCall" || action.kind === "MethodCall" ? action.target.declaration
        : action.kind === "Construct" ? action.initializer === null ? null : action.initializer.declaration : null;
    const definition = target === null ? null : bindings.definition(target);
    for (let count = types.parameterCount(signature); count !== 0; count -= 1) {
        const slot = count - 1;
        const mode = types.parameterAccess(signature, slot);
        const exclusive = mode === "MutArgument";
        if (suspension && !exclusive && count < types.parameterCount(signature)) appendRow(pending, new Prepared(syntax.argument(node, slot)));
        appendRow(pending, new Operand(syntax.argument(node, slot), exclusive ? mutAccess : mode === "OwnedArgument" ? ownedAccess : readAccess,
            exclusive ? types.parameterType(signature, slot) : null,
            exclusive && definition !== null ? syntax.parameter(definition, slot) : null, null, null, false));
    }
    if (action.kind === "MethodCall" && action.target.access !== "Static") {
        if (suspension && types.parameterCount(signature) !== 0) appendRow(pending, new Prepared(action.target.base));
        appendRow(pending, new Operand(action.target.base,
            action.target.access === "Mut" ? mutAccess : action.target.access === "Owned" ? ownedAccess : readAccess, null,
            syntax.receiver(bindings.definition(action.target.declaration)), null, null, false));
    } else if (action.kind === "ResourceCall") {
        if (suspension && types.parameterCount(signature) !== 0) appendRow(pending, new Prepared(action.target.base));
        appendRow(pending, Operand.direct(action.target.base, readAccess));
    } else if (action.kind === "ValueCall") {
        if (suspension && types.parameterCount(signature) !== 0) appendRow(pending, new Prepared(syntax.child(node, 0)));
        appendRow(pending, new Operand(syntax.child(node, 0), invokeAccess, null, node, null, null, false));
    }
}

function acquireEnvironment(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>, writes: mut<Initialization>, held: mut<Grants>,
    task: Operand, arrow: NodeId, closure: Closure, region: uint32 | null, reports: mut<Reports>): boolean {
    const plan = closure.captures;
    if (plan === null) return true;
    const site = syntax.span(arrow);
    if (plan.writes && (task.access.same(readAccess) || task.access.same(ownedAccess))) {
        reports.report(Finding.access("ARROW02", site, task.origin === null ? null : syntax.span(task.origin)));
        return false;
    }
    if (!reports.admitWork("access", plan.count(), site)) return false;
    let sources = createList<Support>();
    for (let index: uint32 = 0; index < plan.count(); index += 1) {
        const capture = plan.at(index);
        const place = capturePlace(syntax, builder, writes.places(), capture.root, capture.site, reports);
        if (place === null) return false;
        const move = capture.grant === "Owned";
        const access = move ? moveAccess : capture.writes ? mutAccess : readAccess;
        const demand = new Operand(arrow, access, null, null, task.delivery, null, false);
        if (!held.acquire(syntax, writes, demand, place, region, reports)) return false;
        if (!move) appendRow(sources, new Support(place, capture.site, false, capture.writes, null, false));
        else if (canCarry(syntax, bindings, headers, builder, place.storage, capture.site, reports, "Potential")) {
            const profile = builder.releases.profile(syntax, bindings, headers, builder, place.storage, capture.site, reports);
            if (profile === null) return false;
            const retained = writes.loans === null ? null : writes.loans.carried(writes, place.root, site, reports, place);
            if (reports.stopped()) return false;
            if (retained !== null) {
                if (!reports.admitWork("access", rowCount(retained), site)) return false;
                for (let position: uint32 = 0; position < rowCount(retained); position += 1) {
                    const support = rowAt(retained, position);
                    if (syntax.kind(support.place.root) === "Arrow") continue;
                    appendRow(sources, new Support(support.place, support.site, support.carried, support.exclusive,
                        null, profile.usesLoans || support.cleanup));
                }
            } else {
                const kind = syntax.kind(place.root);
                if (writes.captured(place.root) || kind === "Parameter" || kind === "ArrowParameter" || kind === "Method") {
                    appendRow(sources, new Support(place, capture.site, true, capture.writes, null, profile.usesLoans));
                }
            }
        }
        if (reports.stopped()) return false;
    }
    if (region === null && writes.live() && rowCount(sources) !== 0) {
        let loans = writes.ensureLoans();
        loans.bind(writes, arrow, plan.writes ? "Mut" : "Read", sources, arrow);
        if (closure.moving && !task.access.same(evaluateAccess)) {
            const prepared = new Operand(arrow, transferAccess, null, null, task.delivery, null, false);
            const environment = writes.places().root(arrow, closure.type, null);
            if (!held.acquire(syntax, writes, prepared, environment, region, reports)) return false;
        }
    }
    return true;
}

export function needsAccessCheck(headers: Headers, action: Action): boolean {
    if (action.kind === "Await" || action.kind === "Yield" || action.kind === "ValueCall") return true;
    if (action.kind === "ExplicitMove") return action.live;
    if (action.kind === "ParameterRead" || action.kind === "LocalRead") return headers.types().kind(action.type) === "Callable";
    if (action.kind === "OperatorUpdate" || action.kind === "Compound"
        || (action.kind === "MethodCall" && (action.target.access === "Mut" || action.target.access === "Owned"))) return true;
    const signature = selectedSignature(action);
    return signature !== null && headers.types().hasNonReadInput(signature);
}

export function checkAccess(syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId,
    builder: mut<BodyBuilder>, writes: mut<Initialization>, handlers: mut<Handlers>, root: NodeId, inactive: PairIndex | null,
    reports: mut<Reports>, exits: mut<OperandExits> | null): boolean {
    let held = new Grants(exits !== null && exits.suspends());
    const valid = orderedAccess(syntax, bindings, headers, owner, builder, writes, handlers, root, inactive, reports, held, exits);
    if (valid) held.complete();
    else held.unwind(writes, syntax.span(root), reports);
    return valid;
}

function orderedAccess(syntax: Syntax, bindings: Bindings, headers: Headers, owner: DeclarationId,
    builder: mut<BodyBuilder>, writes: mut<Initialization>, handlers: mut<Handlers>, root: NodeId, inactive: PairIndex | null,
    reports: mut<Reports>, held: mut<Grants>, exits: mut<OperandExits> | null): boolean {
    const mark = writes.mark();
    const suspension = held.prepared !== null;
    const definition = bindings.definition(owner);
    let pending = createList<Task>();
    appendRow(pending, Operand.direct(root, evaluateAccess));
    while (rowCount(pending) !== 0) {
        let task = popRow(pending);
        if (task.kind === "OperandExit") {
            if (task.close && !held.suspend(syntax, bindings, headers, builder, owner, writes, task.node, reports)) return false;
            if (!task.complete(syntax, builder, writes, handlers, mark, reports)) return false;
            continue;
        }
        if (task.kind === "Arms") {
            const left = task.outcome === "Then" || task.outcome === "Either";
            const right = task.outcome === "Else" || task.outcome === "Either";
            if (!task.started) {
                held.start(writes, task.node);
                task.started = true;
                const operand = task.left;
                appendRow(pending, task);
                if (operand !== null) appendRow(pending, operand);
            } else if (!task.second) {
                if (!writes.alternate(held.branch(), left, syntax.span(task.node), reports)) return false;
                task.second = true;
                const operand = task.right;
                appendRow(pending, task);
                appendRow(pending, operand);
            } else {
                if (!writes.join(held.branch(), left, right, headers.types(), syntax.span(task.node), reports)) return false;
                held.joined();
            }
            continue;
        }
        if (task.kind === "Prepared") {
            if (inactive === null || inactive.lookup(task.node.index(), 0) === null) if (held.prepared !== null) held.prepared.append(task.node);
            continue;
        }
        if (task.kind === "Handoff") {
            const operation = builder.action(task.node);
            if (operation === null) throw new Error("Missing handoff operation");
            if (!recordHandoff(syntax, bindings, headers, builder, owner, writes, task.node, operation,
                task.signature, reports)) return false;
            continue;
        }
        if (task.kind === "Release") {
            if (!held.release(syntax, writes, task, reports)) return false;
            continue;
        }
        if (task.kind === "Result") {
            const sources = dependencies(syntax, bindings, owner, headers, builder, writes,
                task.node, task.access === "Mut" ? "Mut" : "Read", task.type, reports,
                task.access === "Value" ? "Prepared" : "Immediate");
            if (sources === null) return false;
            const region = inactive === null ? null : inactive.lookup(task.node.index(), 0);
            // The formal origins are alternatives. Validate them against preceding
            // operands together, then protect them through each pending index.
            const result = task.delivery ?? held.begin(task.node);
            const first = held.count(result);
            if (!reports.admitWork("access", rowCount(sources), syntax.span(task.node))) return false;
            for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
                const source = rowAt(sources, index);
                if (source.carried || !task.selects(held, source, syntax, reports)) {
                    if (reports.stopped()) return false;
                    continue;
                }
                const exclusive = task.access === "Value" ? source.exclusive : task.access === "Mut";
                const mode = exclusive ? mutAccess : readAccess;
                const demand = new Operand(task.node, mode, null, null, result, null, false);
                if (!held.acquire(syntax, writes, demand, source.place, region, reports)) return false;
            }
            let suffix = task.suffix;
            while (suffix !== null) {
                if (!reports.admitWork("access", 1, syntax.span(task.node))) return false;
                const step = held.projection(suffix);
                suffix = step.outer;
                if (step.guards !== null && !held.forward(result, first, step.guards, syntax.span(task.node), reports)) return false;
            }
            if (task.delivery === null) held.finish(result);
            continue;
        }
        if (task.kind === "Selection") {
            if (!held.acquire(syntax, writes, task.operand, task.place, task.region, reports)) return false;
            continue;
        }
        const site = syntax.span(task.site);
        if (task.kind === "Delivery") {
            if (!reports.admitWork("access", held.count(task), site)) return false;
            held.deliver(task);
            continue;
        }
        if (!reports.admitWork("access", 1, site)) return false;
        let node = builder.delivered(syntax, task.site);
        let action = builder.action(node);
        if (action === null) return false;
        if (task.presentOnly && headers.types().kind(action.type) === "Absence") {
            task = Operand.direct(task.site, evaluateAccess);
        }
        if (action.kind === "MoveClosure") {
            node = syntax.ungroup(syntax.argument(node, 0));
            action = builder.action(node);
            if (action === null || action.kind !== "Closure") throw new Error("Expected moved literal");
        }
        if ((task.access.same(invokeAccess) && action.kind !== "Conditional" && action.kind !== "Coalesce")
            || ((task.access.same(readAccess) || task.access.same(ownedAccess))
            && headers.types().kind(action.type) === "Callable")) {
            const moved = action.kind === "ExplicitMove" ? syntax.argument(node, 0) : null;
            const input = moved === null ? action : builder.action(builder.delivered(syntax, moved));
            if (input === null) throw new Error("Missing moved callable");
            const exclusive = exclusiveInvocation(syntax, bindings, headers, writes, definition, input, site, reports);
            if (reports.stopped()) return false;
            if (task.access.same(invokeAccess)) {
                const call = task.origin === null ? null : builder.action(task.origin);
                if (call === null || call.kind !== "ValueCall") throw new Error("Missing callable value invocation");
                if (exclusive) call.requireExclusive(node);
                task = new Operand(task.site, moved !== null ? transferAccess : exclusive ? mutAccess : readAccess, null, null, task.delivery,
                    null, false);
            } else if (exclusive) {
                reports.report(Finding.access("ARROW02", site, syntax.span(input.kind === "LocalRead" ? input.local : node)));
                return false;
            }
        }
        if (action.kind === "Closure") {
            if (!acquireEnvironment(syntax, bindings, headers, builder, writes, held, task, node, action,
                inactive === null ? null : inactive.lookup(node.index(), 0), reports)) return false;
            continue;
        }
        let place = writes.locate(syntax, definition, action);
        let suffix = task.suffix;
        if (task.access.same(ownedAccess) && !checkResultUse(syntax, headers, node, action, false, reports)) return false;
        if (task.access.same(ownedAccess) && (action.kind === "ParameterRead" || action.kind === "LocalRead" || action.kind === "ConstantRead"
            || action.kind === "PayloadRead" || action.kind === "FieldRead" || action.kind === "IndexRead" || action.kind === "Receiver")) {
            if (!supportsCopy(headers.types(), action.type, "ImplicitlyCopyable", reports, site)) {
                if (reports.stopped()) return false;
                const source = action.kind === "LocalRead" ? syntax.child(action.local, 0)
                    : action.kind === "ParameterRead" ? syntax.parameter(definition, action.parameter)
                    : action.kind === "FieldRead" ? bindings.nameNode(action.field)
                    : action.kind === "ConstantRead" ? bindings.nameNode(action.declaration)
                    : action.kind === "IndexRead" || action.kind === "PayloadRead" ? syntax.child(node, 0)
                    : syntax.receiver(definition) ?? definition;
                reports.report(Finding.mismatch("BODY04", site, syntax.span(source), "ImplicitlyCopyable",
                    headers.types().kind(action.type)));
                return false;
            }
            builder.copyInput(node, action);
        }
        // A copied scalar projected from a view ends its demand at
        // acquisition. The other fields' loans do not travel with it.
        if (task.access.same(ownedAccess) && action.kind !== "Conditional" && action.kind !== "Coalesce"
            && !canCarry(syntax, bindings, headers, builder, action.type, node, reports, "Potential")) {
            task = new Operand(task.site, evaluateAccess, null, null, null, suffix, task.presentOnly);
        }
        if (reports.stopped()) return false;
        if (task.access.same(mutAccess)) {
            const related = task.origin === null ? null : syntax.span(task.origin);
            if (place !== null && !reports.admitWork("access", place.depth, site)) return false;
            if (!writable(syntax, bindings, headers, owner, builder, node)) {
                reports.report(Finding.access("ACCESS01", site, related));
                return false;
            }
            const required = task.required ?? action.type;
            if (required.index() !== (place === null ? action.type : place.storage).index()) {
                const kind = headers.types().kind(action.type);
                if (required.index() !== action.type.index() || kind === "Absence" || kind === "Union"
                    || kind === "Variable" || kind === "Application" || kind === "Never") {
                    reports.report(Finding.access("ACCESS02", site, related));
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
                if (!reports.admitWork("access", 1, site)) return false;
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
            appendRow(pending, new Selection(task, place, region));
            appendRow(pending, held.untilReturn());
            if (!held.acquire(syntax, writes, Operand.direct(task.site, addressAccess), place, region, reports)) return false;
        }
        let delivery = task.delivery;
        let guards: Delivery | null = null;
        if (place === null && delivery === null && (task.access.same(readAccess) || task.access.same(addressAccess) || task.access.same(mutAccess))
            && (action.kind === "Conditional" || action.kind === "Coalesce" || action.kind === "PayloadRead"
                || action.kind === "FieldRead" || action.kind === "IndexRead" || action.kind === "FieldPlace"
                || action.kind === "IndexPlace" || action.kind === "PayloadPlace")) {
            delivery = held.begin(task.site);
            appendRow(pending, delivery);
        }
        while (action.kind === "PayloadRead" || action.kind === "PayloadPlace" || action.kind === "PayloadCopy"
            || action.kind === "FieldRead" || action.kind === "FieldPlace" || action.kind === "FieldCopy"
            || action.kind === "IndexRead" || action.kind === "IndexPlace" || action.kind === "IndexCopy") {
            if (!reports.admitWork("access", 1, site)) return false;
            let protect: Delivery | null = null;
            if (syntax.kind(node) === "Index") {
                const fault = exits === null ? null : exits.take(node, false);
                if (fault !== null) appendRow(pending, fault);
                if (place === null && guards === null) {
                    guards = held.begin(task.site);
                    protect = guards;
                    appendRow(pending, held.untilReturn());
                }
                appendRow(pending, Operand.direct(syntax.child(node, 1), evaluateAccess));
            }
            if (place === null) suffix = held.project(new Projection(action, suffix, protect));
            node = builder.delivered(syntax, syntax.child(node, 0));
            action = builder.action(node);
            if (action === null) return false;
        }

        if (place !== null) continue;
        if (guards !== null) appendRow(pending, guards);
        if (action.kind === "Branch") {
            const test = syntax.kind(node) === "If" ? syntax.child(node, 0) : syntax.loopTest(node);
            if (test !== null) {
                if (!reports.admitWork("access", 1, site)) return false;
                appendRow(pending, Operand.direct(test, evaluateAccess));
            }
            continue;
        }
        const count = syntax.childCount(node);
        if (!reports.admitWork("access", count, site)) return false;
        const signature = action.kind === "OperatorUpdate" ? null : selectedSignature(action);
        const fault = exits === null ? null : exits.take(node, false);
        if (fault !== null && signature === null) appendRow(pending, fault);
        if (exits !== null && (action.kind === "Await" || action.kind === "Yield")) {
            const close = exits.take(node, true);
            if (close !== null) appendRow(pending, close);
        }
        if (action.kind === "Conditional" || action.kind === "Coalesce" || action.kind === "AndThen" || action.kind === "OrElse") {
            const logical = action.kind === "AndThen" || action.kind === "OrElse";
            const access = logical ? evaluateAccess : task.access.same(invokeAccess) ? invokeAccess
                : task.access.same(ownedAccess) && suffix === null ? ownedAccess : delivery !== null ? readAccess : evaluateAccess;
            const invocation = access.same(invokeAccess) ? task.origin : null;
            // Owners can carry grants from either arm. Publish the alternatives together.
            if (delivery === null && (headers.types().kind(action.type) === "Callable"
                || (access.same(ownedAccess) && canCarry(syntax, bindings, headers, builder, action.type, node, reports, "Potential")))) {
                delivery = held.begin(task.site);
                appendRow(pending, delivery);
            }
            const left = new Operand(syntax.child(node, count - 2), access, null, invocation, delivery, suffix,
                task.presentOnly || action.kind === "Coalesce");
            const right = new Operand(syntax.child(node, count - 1), access, null, invocation, delivery, suffix, task.presentOnly);
            const ternary = action.kind === "Conditional";
            if (writes.loans !== null) {
                appendRow(pending, new Arms(node, action.outcome, ternary ? left : null, right));
                if (!ternary) appendRow(pending, left);
            } else {
                appendRow(pending, right);
                appendRow(pending, left);
            }
            if (ternary) appendRow(pending, Operand.direct(syntax.child(node, 0), evaluateAccess));
        } else if (count === 2 && (action.kind === "Arithmetic" || action.kind === "Equal" || action.kind === "NotEqual")) {
            const first = syntax.child(node, 0);
            const second = syntax.child(node, 1);
            const left = builder.action(first);
            const right = builder.action(second);
            if (left === null || right === null) throw new Error("Missing binary operand");
            const identity = action.kind !== "Arithmetic" && headers.types().kind(left.type) === "Nominal"
                && left.type.index() === right.type.index();
            if (suspension || identity) appendRow(pending, held.untilReturn());
            appendRow(pending, Operand.direct(second, evaluateAccess));
            if (suspension) appendRow(pending, new Prepared(first));
            appendRow(pending, Operand.direct(first, identity ? readAccess : evaluateAccess));
        } else if (action.kind === "ExplicitMove") {
            if (action.live) appendRow(pending, new Operand(syntax.argument(node, 0),
                task.access.same(evaluateAccess) ? moveAccess : transferAccess, null, null, delivery, suffix, false));
        } else if (signature !== null || action.kind === "FixedArrayElements") {
            const binding = signature === null ? null : headers.types().resultBinding(signature);
            const access = binding === null ? "Value" : binding.access;
            const supplied = task.access.same(readAccess) || task.access.same(mutAccess) || task.access.same(ownedAccess);
            const carries = access !== "Value" || (binding !== null && binding.count() !== 0)
                || ((action.kind === "ExplicitCopy" || action.kind === "FixedArrayElements")
                    && canCarry(syntax, bindings, headers, builder, action.type, node, reports, "Potential"));
            if (reports.stopped()) return false;
            if (carries && (suffix !== null || supplied)) {
                if (delivery === null && supplied) {
                    delivery = held.begin(task.site);
                    appendRow(pending, delivery);
                }
                appendRow(pending, new Result(node, action.type, access, delivery, suffix));
            }
            appendRow(pending, held.untilReturn());
            if (signature === null) {
                for (let index = count; index > 1; index -= 1) {
                    const element = syntax.child(node, index - 1);
                    if (suspension && index < count) appendRow(pending, new Prepared(element));
                    appendRow(pending, Operand.direct(element, ownedAccess));
                }
                continue;
            }
            if (fault !== null) appendRow(pending, fault);
            if (writes.live() && (inactive === null || inactive.lookup(node.index(), 0) === null)
                && (headers.types().hasNonReadInput(signature) || (action.kind === "MethodCall" && action.target.access === "Owned"))) {
                appendRow(pending, new Handoff(node, signature));
            }
            scheduleCall(syntax, bindings, headers, pending, node, action, signature, suspension);
        } else if (action.kind === "OperatorUpdate" || action.kind === "Compound" || action.kind === "ReplacePayload" || action.kind === "ReplaceIndex" || action.kind === "ReplaceField" || action.kind === "InitializeField" || action.kind === "ConditionalFieldWrite") {
            appendRow(pending, held.untilReturn());
            if (writes.loans !== null && action.kind !== "Compound" && action.kind !== "OperatorUpdate") {
                appendRow(pending, Operand.direct(syntax.child(node, 0), storeAccess));
            }
            appendRow(pending, Operand.direct(syntax.child(node, 1), evaluateAccess));
            appendRow(pending, Operand.direct(syntax.child(node, 0), action.kind === "Compound" || action.kind === "OperatorUpdate" ? mutAccess : addressAccess));
        } else if (action.kind !== "DeclareLocal" && action.kind !== "Construct" && action.kind !== "Comptime" && action.kind !== "FixedArrayZero") {
            const start = action.kind === "BindLocal" ? count - 1
                : action.kind === "ConditionalLocalWrite" || action.kind === "ReplaceLocal" || action.kind === "InitializeLocal"
                    || action.kind === "ReplaceParameter" || action.kind === "InitializeParameter" || action.kind === "ConditionalParameterWrite"
                    || action.kind === "CheckOverflow" ? 1 : 0;
            if (writes.loans !== null && start === 1 && syntax.kind(node) === "Assign") {
                appendRow(pending, Operand.direct(syntax.child(node, 0), storeAccess));
            }
            for (let index = count; index > start; index -= 1) {
                appendRow(pending, Operand.direct(syntax.child(node, index - 1), evaluateAccess));
            }
        }
    }
    return true;
}

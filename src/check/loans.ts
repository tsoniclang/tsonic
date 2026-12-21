import { DeclarationList, NodeList } from "../model/id-lists.js";
import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { supportsCopy } from "../types/relations.js";
import { Origin, type ResultAccess, type ResultBinding } from "../types/origins.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import { writable } from "./members.js";
import { type Action, selectedSignature } from "./operations.js";
import type { Place } from "./places.js";

type Permission = "Read" | "Mut";
// A destination identifies the storage being installed. No reached
// borrowing edge may lead back into this owner.
type Need = "Value" | "Cleanup" | NodeId;

export function canCarry(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    storage: TypeId, site: NodeId, reports: mut<Reports>, mode: "Potential" | "BorrowedStorage"): boolean {
    const profile = builder.releases.profile(syntax, bindings, headers, builder, storage, site, reports);
    return profile === null || profile.borrows || (mode === "Potential" && profile.possible);
}

export class Support {
    readonly place: Place;
    readonly site: NodeId;
    readonly carried: boolean;
    readonly exclusive: boolean;

    readonly path: Origin | null;
    readonly cleanup: boolean;

    constructor(place: Place, site: NodeId, carried: boolean, exclusive: boolean, path: Origin | null, cleanup: boolean) {
        this.cleanup = cleanup;
        this.path = path;
        this.place = place;
        this.site = site;
        this.carried = carried;
        this.exclusive = exclusive;
    }
}

function projects(origin: Origin | null, place: Place | null): boolean {
    if (origin === null) return true;
    for (let current = place; current !== null && current.depth !== 0; current = current.parent) {
        if (current.depth <= origin.fieldCount() && current.field !== null
            && current.field.index() !== origin.field(current.depth - 1).index()) return false;
    }
    return true;
}

function projection(into: Place | null): DeclarationList {
    let fields = new DeclarationList();
    for (let current = into; current !== null && current.parent !== null; current = current.parent) {
        if (current.field === null) fields.clear();
        else fields.append(current.field);
    }
    fields.reverse();
    return fields;
}

export function incomingPath(place: Place): Origin | null {
    return place.depth === 0 ? null : new Origin(projection(place), null, "Value", true, "Common", null);
}

// Rebase a carried leaf at the selected subobject. An element or union
// payload retains the common bound at its enclosing aggregate.
function rebase(source: Support, from: Place | null, into: Place | null): Support {
    const path = source.path;
    const skip = from === null ? 0 : from.depth;
    if (skip === 0 && (into === null || into.depth === 0)) return source;
    let fields = projection(into);
    if (path !== null && (into === null || !into.indexed)) {
        for (let index = skip; index < path.fieldCount(); index += 1) fields.append(path.field(index));
    }
    const result = fields.count() === 0 ? null : new Origin(fields, path === null ? null : path.parameter,
        path === null ? (source.exclusive ? "Mut" : "Read") : path.access, source.carried, path === null ? "Common" : path.shape, null);
    return new Support(source.place, source.site, source.carried, source.exclusive, result, source.cleanup);
}

function commonPrefix(left: Origin, right: Origin | null): boolean {
    if (right === null) return true;
    for (let index: uint32 = 0; index < left.fieldCount() && index < right.fieldCount(); index += 1) {
        if (left.field(index).index() !== right.field(index).index()) return false;
    }
    return true;
}

function throughLoan(syntax: Syntax, builder: BodyBuilder, headers: Headers, place: Place): boolean {
    for (let part: Place | null = place; part !== null; part = part.parent) {
        if (part.field !== null && headers.loanAccess(builder.bindings,
            syntax.fieldType(builder.bindings.definition(part.field))) !== "Value") return true;
    }
    return false;
}

class Loan {
    readonly local: NodeId;
    readonly mode: Permission;
    readonly sources: List<Support>;
    positions: PairIndex | null;
    cleanup: boolean;
    pending: boolean;

    constructor(local: NodeId, mode: Permission, sources: List<Support>) {
        this.positions = null;
        this.cleanup = false;
        this.pending = false;
        this.local = local;
        this.mode = mode;
        this.sources = sources;
    }
}

class Child {
    readonly loan: Loan;
    readonly source: Place;
    readonly exclusive: boolean;

    readonly slot: uint32;

    constructor(loan: Loan, source: Place, exclusive: boolean, slot: uint32) {
        this.slot = slot;
        this.exclusive = exclusive;
        this.loan = loan;
        this.source = source;
    }
}

export function exclusiveInvocation(syntax: Syntax, bindings: Bindings, headers: Headers, writes: Initialization, owner: NodeId,
    action: Action, site: Span, reports: mut<Reports>): boolean {
    if (action.kind === "Closure") return action.captures !== null && action.captures.writes;
    if (action.kind === "ParameterRead") return headers.parameterAccess(syntax.parameter(owner, action.parameter)) === "MutArgument";
    if (action.kind === "LocalRead") return action.access === "Mut" || writes.writingCallback(syntax, action.local, site, reports);
    if (action.kind === "FieldRead") return headers.loanAccess(bindings, syntax.fieldType(bindings.definition(action.field))) === "Mut";
    const signature = selectedSignature(action);
    return signature !== null && headers.types().resultBinding(signature).access === "Mut";
}

function writer(syntax: Syntax, source: Support): boolean {
    return source.exclusive && syntax.kind(source.place.root) === "Arrow";
}

export function readCallable(syntax: Syntax, sources: List<Support>, site: Span, reports: mut<Reports>): boolean {
    if (!reports.admitWork("access", rowCount(sources), site)) return false;
    for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
        const source = rowAt(sources, index);
        if (!writer(syntax, source)) continue;
        reports.report(Finding.access("ARROW02", site, syntax.span(source.place.root)));
        return false;
    }
    return true;
}

class Demand {
    readonly loan: Loan;
    readonly part: Place | null;

    constructor(loan: Loan, part: Place | null) {
        this.loan = loan;
        this.part = part;
    }
}

class Family {
    binding: Loan | null;
    children: List<Child>;

    constructor() {
        this.binding = null;
        this.children = createList<Child>();
    }
}

export class Loans {
    private readonly roots: PairIndex;
    private paths: PairIndex | null;
    private families: List<Family>;

    constructor() {
        this.roots = new PairIndex();
        this.paths = null;
        this.families = createList<Family>();
    }

    private family(this: mut<Loans>, root: NodeId): mut<Family> {
        const next = rowCount(this.families);
        const prior = this.roots.insert(root.index(), 0, next);
        if (prior === null) appendRow(this.families, new Family());
        return editRow(this.families, prior ?? next);
    }

    private lookup(root: NodeId): Family | null {
        const position = this.roots.lookup(root.index(), 0);
        return position === null ? null : rowAt(this.families, position);
    }

    private binding(root: NodeId): Loan | null {
        const family = this.lookup(root);
        return family === null ? null : family.binding;
    }

    writing(syntax: Syntax, writes: Initialization, root: NodeId, site: Span, reports: mut<Reports>): boolean {
        const loan = this.binding(root);
        if (loan === null) return false;
        if (loan.mode === "Mut") return true;
        if (!reports.admitWork("access", rowCount(loan.sources), site)) return false;
        for (let index: uint32 = 0; index < rowCount(loan.sources); index += 1) {
            if (writes.holds(root, index) && writer(syntax, rowAt(loan.sources, index))) return true;
        }
        return false;
    }

    pendingReturn(this: mut<Loans>, local: NodeId, active: boolean): void {
        const position = this.roots.lookup(local.index(), 0);
        if (position === null) return;
        let family = editRow(this.families, position);
        if (family.binding !== null) family.binding.pending = active;
    }

    carries(local: NodeId): boolean { return this.binding(local) !== null; }

    required(local: NodeId, need: "Cleanup" | "Value"): boolean {
        const loan = this.binding(local);
        return loan !== null && (need === "Value" || loan.cleanup);
    }

    carried(writes: Initialization, root: NodeId, site: Span, reports: mut<Reports>, part: Place | null): List<Support> | null {
        const loan = this.binding(root);
        if (loan === null) return null;
        if (loan.positions === null && (part === null || part.depth === 0)) return loan.sources;
        if (!reports.admitWork("access", rowCount(loan.sources), site)) return null;
        let active = createList<Support>();
        for (let index: uint32 = 0; index < rowCount(loan.sources); index += 1) {
            if (!writes.holds(root, index)) continue;
            const source = rowAt(loan.sources, index);
            if (part === null || part.depth === 0) appendRow(active, source);
            else {
                if (!reports.admitWork("access", part.depth + (source.path === null ? 0 : source.path.fieldCount()), site)) return null;
                if (projects(source.path, part)) appendRow(active, rebase(source, part, null));
            }
        }
        return active;
    }

    private key(positions: mut<PairIndex>, source: Support): uint32 {
        let key: uint32 = (source.cleanup ? 4 : 0) + (source.carried ? 2 : 0) + (source.exclusive ? 1 : 0);
        const path = source.path;
        if (path !== null) {
            for (let index: uint32 = 0; index < path.fieldCount(); index += 1) {
                const next = positions.count() + 8;
                key = positions.insert(key, path.field(index).index(), next) ?? next;
            }
        }
        return key;
    }

    acquire(syntax: Syntax, writes: mut<Initialization>, sources: List<Support>, site: Span, reports: mut<Reports>,
        need: Need): boolean {
        if (!reports.admitWork("access", rowCount(sources), site)) return false;
        for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
            const source = rowAt(sources, index);
            if (source.carried) continue;
            if (!this.touch(syntax, writes, source.place, source.exclusive ? "Mut" : "Read", site, reports, need)) return false;
            if (source.exclusive && !writes.invalidate(source.place, true, site, reports, null)) return false;
        }
        return true;
    }

    install(this: mut<Loans>, writes: mut<Initialization>, target: Place, sources: List<Support>,
        site: Span, reports: mut<Reports>): boolean {
        const family = this.family(target.root);
        const loan = family.binding ??= new Loan(target.root, "Read", createList<Support>());
        const keys = this.paths ??= new PairIndex();
        const existing = loan.positions;
        const positions = loan.positions ??= new PairIndex();
        if (!reports.admitWork("access", rowCount(loan.sources) + rowCount(sources), site)) return false;
        for (let index: uint32 = 0; index < rowCount(loan.sources); index += 1) {
            const prior = rowAt(loan.sources, index);
            const length = prior.path === null ? 0 : prior.path.fieldCount();
            if (!reports.admitWork("access", target.depth + length, site)) return false;
            if (existing === null) positions.insert(prior.place.ordinal, this.key(keys, prior), index);
            if (target.depth <= length && projects(prior.path, target)) writes.retire(target.root, index);
        }
        for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
            const source = rowAt(sources, index);
            if (!reports.admitWork("access", target.depth + (source.path === null ? 0 : source.path.fieldCount()), site)) return false;
            const stored = rebase(source, null, target);
            const slot = rowCount(loan.sources);
            const previous = positions.insert(stored.place.ordinal, this.key(keys, stored), slot);
            if (previous === null) {
                appendRow(loan.sources, stored);
                if (stored.cleanup) loan.cleanup = true;
                if (!stored.carried) appendRow(this.family(stored.place.root).children, new Child(loan, stored.place, stored.exclusive, slot));
            }
            const backing = stored.place.root;
            const borrowed = !stored.carried && backing.index() > target.root.index();
            writes.grant(target.root, previous ?? slot, target.root, borrowed ? backing : null);
        }
        return true;
    }

    bind(this: mut<Loans>, writes: mut<Initialization>, local: NodeId, mode: Permission, sources: List<Support>,
        lifetime: NodeId): void {
        const loan = new Loan(local, mode, sources);
        this.family(local).binding = loan;
        for (let slot: uint32 = 0; slot < rowCount(sources); slot += 1) {
            const source = rowAt(sources, slot);
            if (source.cleanup) loan.cleanup = true;
            if (!source.carried) appendRow(this.family(source.place.root).children, new Child(loan, source.place, source.exclusive, slot));
            writes.grant(local, slot, lifetime, null);
        }
    }

    require(syntax: Syntax, writes: Initialization, root: NodeId, site: Span, reports: mut<Reports>, part: Place | null,
        need: Need): boolean {
        const invalid = this.invalid(writes, root, part, site, reports, need);
        if (invalid === null) return !reports.stopped();
        const self = need !== "Value" && need !== "Cleanup" && need.index() === invalid.index();
        reports.report(Finding.access(self ? "ORIGIN02" : "LOAN02", site, syntax.span(invalid)));
        return false;
    }

    invalid(writes: Initialization, root: NodeId, part: Place | null, site: Span, reports: mut<Reports>,
        need: Need): NodeId | null {
        const destination = need === "Value" || need === "Cleanup" ? null : need.index();
        if (root.index() === destination) return root;
        const cleanupOnly = need === "Cleanup";
        const loan = this.binding(root);
        if (loan === null || (cleanupOnly && !loan.cleanup)) return null;
        let pending = createList<Demand>();
        const seen = new PairIndex();
        appendRow(pending, new Demand(loan, part));
        while (rowCount(pending) !== 0) {
            const demand = popRow(pending);
            const next = demand.loan;
            if (seen.insert(next.local.index(), demand.part === null ? 0 : demand.part.ordinal + 1, 0) !== null) continue;
            if (!reports.admitWork("access", rowCount(next.sources), site)) return null;
            for (let index: uint32 = 0; index < rowCount(next.sources); index += 1) {
                const source = rowAt(next.sources, index);
                if (cleanupOnly && next.local.index() === root.index() && !source.cleanup) continue;
                if (demand.part !== null && source.path !== null && !reports.admitWork("access", demand.part.depth, site)) return null;
                if (!writes.holds(next.local, index) || !projects(source.path, demand.part)) continue;
                if (!writes.granted(next.local, index)) return next.local;
                if (source.carried) continue;
                if (source.place.root.index() === destination) return source.place.root;
                const parent = this.binding(source.place.root);
                if (parent !== null) appendRow(pending, new Demand(parent, source.place));
            }
        }
        return null;
    }

    touch(syntax: Syntax, writes: mut<Initialization>, place: Place, access: Permission | "Store", site: Span, reports: mut<Reports>,
        need: Need): boolean {
        // A store displaces children here. The write checks whether the
        // location or its cleanup actually needs the previous backing.
        if (access !== "Store" && !this.require(syntax, writes, place.root, site, reports, place, need)) return false;
        const family = this.lookup(place.root);
        if (family === null) return true;
        if (!reports.admitWork("access", rowCount(family.children), site)) return false;
        for (let index: uint32 = 0; index < rowCount(family.children); index += 1) {
            const child = rowAt(family.children, index);
            if (access === "Read" && !child.exclusive) continue;
            if (this.binding(child.loan.local) !== child.loan || !writes.granted(child.loan.local, child.slot)) continue;
            if (!reports.admitWork("access", place.depth + child.source.depth, site)) return false;
            if (!place.overlaps(child.source)) continue;
            if (child.loan.pending || syntax.kind(child.loan.local) === "Using" || syntax.kind(child.loan.local) === "Constructor") {
                reports.report(Finding.access("LOAN02", site, syntax.span(child.loan.local)));
                return false;
            }
            writes.expire(child.loan.local, child.slot);
        }
        return true;
    }

    within(syntax: Syntax, builder: BodyBuilder, headers: Headers, writes: Initialization, owner: NodeId, contract: ResultBinding,
        sources: List<Support>, site: Span, reports: mut<Reports>, target: Place | null,
        returning: mut<List<Support>> | null): boolean {
        if (!reports.admitWork("access", rowCount(sources), site)) return false;
        let pending = createList<Support>();
        for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
            const source = rowAt(sources, index);
            if (writer(syntax, source)) continue;
            const seen = new PairIndex();
            if (!reports.admitWork("access", (target === null ? 0 : target.depth) + (source.path === null ? 0 : source.path.fieldCount()), site)) return false;
            const resultPath = rebase(source, null, target).path;
            appendRow(pending, source);
            while (rowCount(pending) !== 0) {
                const current = popRow(pending);
                const root = current.place.root;
                if (seen.insert(current.place.ordinal, current.carried ? 1 : 0, 0) !== null) continue;
                if (!reports.admitWork("access", contract.count() + current.place.depth, site)) return false;
                // A parent can be scoped to the try body. Its backing
                // must remain protected even after that local disappears.
                if (returning !== null && !current.carried) appendRow(returning, current);
                const incoming = current.carried ? incomingPath(current.place) : null;
                let previous: Origin | null = null;
                let permitted = false;
                for (let position: uint32 = 0; position < contract.count(); position += 1) {
                    const expected = contract.at(position);
                    if (!reports.admitWork("access", expected.fieldCount() * 2, site)) return false;
                    if (!commonPrefix(expected, resultPath)) continue;
                    if (previous !== null && (previous.fieldCount() !== expected.fieldCount() || !commonPrefix(previous, expected))) {
                        if (!permitted) break;
                        permitted = false;
                    }
                    previous = expected;
                    const parameter = expected.parameter;
                    const input = parameter === null ? owner : syntax.parameter(owner, parameter);
                    if (input.index() !== root.index()) continue;
                    if (!expected.carried || (current.carried && selects(expected, incoming))) permitted = true;
                }
                if (permitted) continue;
                const loan = this.binding(root);
                const local = builder.action(root);
                const alias = local !== null && local.kind === "BindLocal" && local.access !== "Value";
                if (current.carried || loan === null || syntax.kind(root) === "Using"
                    || (!alias && !throughLoan(syntax, builder, headers, current.place))) {
                    reports.report(Finding.access("ORIGIN02", site, syntax.span(root)));
                    return false;
                }
                if (!reports.admitWork("access", rowCount(loan.sources), site)) return false;
                for (let slot: uint32 = 0; slot < rowCount(loan.sources); slot += 1) {
                    if (!writes.holds(root, slot)) continue;
                    const parent = rowAt(loan.sources, slot);
                    if (!reports.admitWork("access", current.place.depth, site)) return false;
                    if (projects(parent.path, current.place)) appendRow(pending, parent);
                }
            }
        }
        return true;
    }
}

// Call operands are visited outside in. Apply their result paths inside
// out, once the actual support is known. A null origin groups all payloads.
class Transfer {
    readonly origin: Origin | null;
    readonly outer: Transfer | null;

    constructor(origin: Origin | null, outer: Transfer | null) {
        this.origin = origin;
        this.outer = outer;
    }
}

function selects(target: Origin, path: Origin | null): boolean {
    const depth = target.inputDepth;
    if (depth === null || path === null) return true;
    const start = target.fieldCount() - depth;
    for (let index: uint32 = 0; index < depth && index < path.fieldCount(); index += 1) {
        if (target.field(start + index).index() !== path.field(index).index()) return false;
    }
    return true;
}

function forward(sources: mut<List<Support>>, source: Support,
    transfer: Transfer | null, site: Span, reports: mut<Reports>): boolean {
    let path = source.path;
    for (let step = transfer; step !== null; step = step.outer) {
        const target = step.origin;
        const length = path === null ? 0 : path.fieldCount();
        if (!reports.admitWork("access", 1 + length + (target === null ? 0 : target.fieldCount()), site)) return false;
        if (target !== null && !selects(target, path)) return true;
        const depth = target === null ? null : target.inputDepth;
        if (target === null || target.shape !== "Subtree" || depth === null || path === null || length <= depth) {
            path = target;
            continue;
        }
        if (target.fieldCount() === 0) continue;
        let fields = new DeclarationList();
        for (let index: uint32 = 0; index < target.fieldCount(); index += 1) fields.append(target.field(index));
        for (let index = depth; index < length; index += 1) fields.append(path.field(index));
        path = new Origin(fields, target.parameter, path.access, source.carried, path.shape, null);
    }
    appendRow(sources, path === source.path ? source : new Support(source.place, source.site, source.carried, source.exclusive, path, source.cleanup));
    return true;
}

class Requirement {
    readonly node: NodeId;
    readonly mode: Permission;
    readonly required: TypeId | null;
    readonly transfer: Transfer | null;

    constructor(node: NodeId, mode: Permission, required: TypeId | null, transfer: Transfer | null) {
        this.transfer = transfer;
        this.node = node;
        this.mode = mode;
        this.required = required;
    }
}

function derive(syntax: Syntax, headers: Headers, action: Action, node: NodeId, signature: TypeId, outer: Transfer | null,
    contract: ResultBinding, pending: mut<List<Requirement>>, reports: mut<Reports>): boolean {
    if (!reports.admitWork("access", contract.count(), syntax.span(node))) return false;
    for (let next = contract.count(); next > 0; next -= 1) {
        const origin = contract.at(next - 1);
        const parameter = origin.parameter;
        // Narrow a known map before walking its inputs. Chains forwarding
        // the same pair must not multiply the two choices at every call.
        if (outer !== null && outer.origin !== null) {
            if (!reports.admitWork("access", origin.fieldCount(), syntax.span(node))) return false;
            if (!selects(outer.origin, origin)) continue;
        }
        const transfer = new Transfer(origin, outer);
        const mode = origin.access === "Mut" && !origin.carried ? "Mut" : "Read";
        if (parameter !== null) {
            const carrier = origin.carried ? headers.types().parameterType(signature, parameter) : null;
            appendRow(pending, new Requirement(syntax.argument(node, parameter), mode, carrier, transfer));
        } else if (action.kind === "MethodCall") {
            appendRow(pending, new Requirement(action.target.base, mode, origin.carried ? action.type : null, transfer));
        } else throw new Error("Missing origin receiver");
    }
    return true;
}

function refuse(syntax: Syntax, node: NodeId, reports: mut<Reports>): null {
    reports.report(Finding.access("LOAN01", syntax.span(node), null));
    return null;
}

// Reborrowing keeps the alias as a parent. Only a value copy can
// follow the storage it names to obtain the loans in that storage.
function contents(syntax: Syntax, builder: BodyBuilder, writes: mut<Initialization>, owner: NodeId,
    source: Place, target: NodeId | null, site: Span, reports: mut<Reports>): Place | null {
    let place = source;
    let suffix: List<Place> | null = null;
    while ((target === null || place.root.index() !== target.index()) && !writes.captured(place.root)) {
        const binding = builder.action(place.root);
        if (binding === null || binding.kind !== "BindLocal" || binding.access === "Value") break;
        if (!reports.admitWork("access", 1 + place.depth, site)) return null;
        const value = syntax.child(place.root, syntax.childCount(place.root) - 1);
        const initial = builder.action(builder.delivered(syntax, value));
        const direct = writes.locate(syntax, owner, initial);
        if (direct === null || direct.grant !== null) break;
        while (place.parent !== null) {
            appendRow((suffix ??= createList<Place>()), place);
            place = place.parent;
        }
        place = direct;
    }
    if (suffix !== null) {
        const places = writes.places();
        while (rowCount(suffix) !== 0) place = places.append(place, popRow(suffix));
    }
    return place;
}

export function dependencies(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: Headers, builder: mut<BodyBuilder>,
    writes: mut<Initialization>, source: NodeId, permission: Permission, type: TypeId, reports: mut<Reports>,
    purpose: "Referent" | "Environment" | "Guard" | "Immediate" | "Prepared" | NodeId): List<Support> | null {
    const definition = bindings.definition(owner);
    const types = headers.types();
    const immediate = purpose === "Immediate" || purpose === "Prepared";
    const replacement = immediate || purpose === "Guard" || purpose === "Referent" || purpose === "Environment" ? null : purpose;
    const environment = purpose === "Environment" || replacement !== null || purpose === "Prepared";
    let sources = createList<Support>();
    let pending = createList<Requirement>();
    const common = environment && (types.kind(type) === "Union" || types.kind(type) === "Interface");
    appendRow(pending, new Requirement(source, permission, type, common ? new Transfer(null, null) : null));
    while (rowCount(pending) !== 0) {
        const demand = popRow(pending);
        const node = builder.delivered(syntax, demand.node);
        const site = syntax.span(node);
        if (!reports.admitWork("access", 1, site)) return null;
        const action = builder.action(node);
        if (action === null) return null;
        const delivered = action.kind === "OperatorUpdate" ? types.resultType(action.signature) : action.type;
        if (types.kind(delivered) === "Never") continue;
        if (action.kind === "Conditional" || action.kind === "Coalesce") {
            const count = syntax.childCount(node);
            if (action.outcome === "Either" || action.outcome === "Else") {
                appendRow(pending, new Requirement(syntax.child(node, count - 1), demand.mode, demand.required, demand.transfer));
            }
            if (action.outcome === "Either" || action.outcome === "Then") {
                appendRow(pending, new Requirement(syntax.child(node, count - 2), demand.mode, demand.required, demand.transfer));
            }
            continue;
        }
        const carrying = (environment || demand.transfer !== null) && demand.required !== null;
        if (carrying) {
            if (!canCarry(syntax, bindings, headers, builder, delivered, node, reports, "Potential")) continue;
            if (reports.stopped()) return null;
            if (action.kind === "MoveClosure" || action.kind === "ExplicitMove" || action.kind === "ExplicitCopy") {
                appendRow(pending, new Requirement(syntax.argument(node, 0), demand.mode, demand.required, demand.transfer));
                continue;
            }
            if (action.kind === "Closure") {
                const captures = writes.loans === null ? null : writes.loans.carried(writes, node, site, reports, null);
                if (reports.stopped()) return null;
                if (captures !== null) {
                    if (!reports.admitWork("access", rowCount(captures), site)) return null;
                    const environment = new Transfer(null, demand.transfer);
                    for (let index: uint32 = 0; index < rowCount(captures); index += 1) {
                        if (!forward(sources, rowAt(captures, index), environment, site, reports)) return null;
                    }
                }
                // A writer needs exclusive invocation even when it owns
                // every capture and therefore borrows no storage.
                if (action.captures !== null && action.captures.writes && !forward(sources,
                    new Support(writes.places().root(node, action.type, null), node, true, true, null, false),
                    demand.transfer, site, reports)) return null;
                continue;
            }
            if (action.kind === "FunctionValue" || action.kind === "ExternalValue" || action.kind === "ConstantRead"
                || action.kind === "FixedArrayZero" || (action.kind === "Construct" && action.initializer === null)) continue;
            if (action.kind === "FixedArrayElements") {
                const count = syntax.argumentCount(node);
                if (!reports.admitWork("access", count, site)) return null;
                const elements = new Transfer(null, demand.transfer);
                for (let slot = count; slot > 0; slot -= 1) {
                    appendRow(pending, new Requirement(syntax.argument(node, slot - 1), demand.mode, demand.required, elements));
                }
                continue;
            }
        }
        let place = writes.locate(syntax, definition, action);
        if (!carrying && demand.mode === "Read" && types.kind(action.type) === "Callable") {
            const exclusive = exclusiveInvocation(syntax, bindings, headers, writes, definition, action, site, reports);
            if (reports.stopped()) return null;
            if (exclusive) {
                reports.report(Finding.access("ARROW02", site, syntax.span(place === null ? node : place.root)));
                return null;
            }
        }
        if (demand.mode === "Mut") {
            if (!writable(syntax, bindings, headers, owner, builder, node)) return refuse(syntax, node, reports);
            if (demand.required !== null && demand.required.index() !== (place === null ? action.type : place.storage).index()) {
                const kind = types.kind(action.type);
                if (place === null || action.type.index() !== demand.required.index() || kind === "Absence" || kind === "Union"
                    || kind === "Variable" || kind === "Application") return refuse(syntax, node, reports);
                builder.takePayload(demand.node);
            }
        }
        if (place !== null) {
            // A returned address is relative to the selected grant. Its
            // possible owners come from the call, never the call node itself.
            if (place.grant !== null) {
                appendRow(pending, new Requirement(place.root, place.grant, null, demand.transfer));
                continue;
            }
            if (carrying) {
                place = contents(syntax, builder, writes, definition, place, replacement, site, reports);
                if (place === null) return null;
                if (replacement !== null && place.root.index() === replacement.index()) {
                    if (!forward(sources, new Support(place, node, true, false, null, false), demand.transfer, site, reports)) return null;
                    continue;
                }
                const retained = writes.loans === null ? null : writes.loans.carried(writes, place.root, site, reports, place);
                if (reports.stopped()) return null;
                if (retained !== null) {
                    if (!reports.admitWork("access", rowCount(retained), site)) return null;
                    for (let index: uint32 = 0; index < rowCount(retained); index += 1) {
                        if (!forward(sources, rowAt(retained, index), demand.transfer, site, reports)) return null;
                    }
                    continue;
                }
                const kind = syntax.kind(place.root);
                if (!writes.captured(place.root) && kind !== "Parameter" && kind !== "ArrowParameter"
                    && kind !== "Method" && kind !== "Using") continue;
            } else if (action.kind === "LocalCopy" || action.kind === "ParameterCopy" || action.kind === "FieldCopy"
                || action.kind === "IndexCopy" || action.kind === "PayloadCopy" || action.kind === "ReceiverCopy") return refuse(syntax, node, reports);
            if (!forward(sources, new Support(place, node, carrying, demand.mode === "Mut", null, false), demand.transfer, site, reports)) return null;
            continue;
        }
        if (action.kind === "FieldRead" || action.kind === "IndexRead" || action.kind === "PayloadRead") {
            appendRow(pending, new Requirement(syntax.child(node, 0), demand.mode, null, demand.transfer));
            continue;
        }
        const signature = selectedSignature(action);
        // Keep the actual temporary as a local origin through the call.
        // Even a temporary with no inner loans cannot support an escape.
        if (immediate && !carrying && demand.mode === "Read" && (signature === null || types.resultBinding(signature).access === "Value")) {
            const temporary = new Support(writes.places().root(node, delivered, null), node, false, false, null, false);
            if (!forward(sources, temporary, demand.transfer, site, reports)) return null;
            appendRow(pending, new Requirement(node, "Read", delivered, demand.transfer ?? new Transfer(null, null)));
            continue;
        }
        if (purpose === "Guard" && demand.mode === "Read" && (action.kind === "ExplicitMove"
            || (signature !== null && types.resultBinding(signature).access === "Value"))) continue;
        if (signature === null) return refuse(syntax, node, reports);
        const contract = types.resultBinding(signature);
        if ((contract.access === "Value" && !carrying) || (demand.mode === "Mut" && contract.access !== "Mut")) return refuse(syntax, node, reports);
        if (!derive(syntax, headers, action, node, signature, demand.transfer, contract, pending, reports)) return null;
    }
    return sources;
}

export function carriedOrigins(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: Headers,
    builder: mut<BodyBuilder>, writes: mut<Initialization>, source: NodeId, reports: mut<Reports>): NodeList | null {
    const action = builder.action(builder.delivered(syntax, source));
    if (action === null) return null;
    const sources = dependencies(syntax, bindings, owner, headers, builder, writes, source, "Read", action.type, reports, "Prepared");
    if (sources === null || !readCallable(syntax, sources, syntax.span(source), reports)) return null;
    let roots = new NodeList();
    if (rowCount(sources) === 0) return roots;
    const seen = new PairIndex();
    if (!reports.admitWork("access", rowCount(sources), syntax.span(source))) return null;
    for (let index: uint32 = 0; index < rowCount(sources); index += 1) {
        const current = rowAt(sources, index);
        const root = current.place.root;
        if (seen.insert(root.index(), current.carried ? 1 : 0, 0) !== null) continue;
        // Delivery has already resolved every carried input. Following
        // the slot again would read a later installation in that slot.
        roots.append(current.carried ? root : current.site);
    }
    return roots;
}

export function checkResultUse(syntax: Syntax, headers: Headers, node: NodeId, action: Action,
    inferred: boolean, reports: mut<Reports>): boolean {
    const signature = selectedSignature(action);
    if (signature === null || inferred) return true;
    const types = headers.types();
    const access = types.resultBinding(signature).access;
    if (access === "Value") return true;
    if (access === "Read" && supportsCopy(types, types.resultType(signature), "ImplicitlyCopyable", reports, syntax.span(node))) {
        if (action.kind !== "MethodCall" && action.kind !== "SourceCall" && action.kind !== "ExternalCall" && action.kind !== "ValueCall"
            && action.kind !== "OperatorCall" && action.kind !== "OperatorUpdate") throw new Error("No delivery for borrowed result");
        action.resultCopy = true;
        return true;
    }
    if (!reports.stopped()) reports.report(Finding.access("LOAN01", syntax.span(node), null));
    return false;
}

export function bindLoan(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: Headers, builder: mut<BodyBuilder>,
    writes: mut<Initialization>, node: NodeId, action: Action, contract: ResultBinding | null,
    destination: TypeId | null, scope: NodeId, intercepted: boolean, reports: mut<Reports>): boolean {
    if (action.kind === "Return" && syntax.childCount(node) === 0) return true;
    if (action.kind !== "BindLocal" && contract === null) return true;
    const access: ResultAccess = action.kind === "BindLocal" ? action.access : contract === null ? "Value" : contract.access;
    const operand = action.kind === "Return" || action.kind === "BindLocal"
        ? syntax.child(node, syntax.childCount(node) - 1) : node;
    const sourceAction = builder.action(syntax.ungroup(operand));
    const environment = access === "Value" && sourceAction !== null && canCarry(syntax, bindings, headers, builder, sourceAction.type, operand, reports,
        "Potential");
    if (reports.stopped()) return false;
    if (access === "Value" && !environment) return true;
    const storage = action.kind === "BindLocal" ? action.storage : destination;
    if (storage === null) throw new Error("Missing loan destination");
    const sources = dependencies(syntax, bindings, owner, headers, builder, writes, operand, access === "Value" ? "Read" : access,
        storage, reports, environment ? "Environment" : "Referent");
    if (sources === null) return false;
    if (environment && rowCount(sources) === 0) return true;
    const loans = writes.loans ??= new Loans();
    const returning = intercepted && action.kind === "Return" ? createList<Support>() : null;
    if (contract !== null && !loans.within(syntax, builder, headers, writes, scope, contract, sources,
        syntax.span(operand), reports, null, returning)) return false;
    const mode: Permission = access === "Mut" ? "Mut" : "Read";
    const mutableCallback = action.kind === "BindLocal" && syntax.kind(node) === "Let" && headers.types().kind(action.storage) === "Callable";
    if (environment && !mutableCallback && !readCallable(syntax, sources, syntax.span(operand), reports)) return false;
    if (!writes.live()) return true;
    if (!loans.acquire(syntax, writes, sources, syntax.span(operand), reports, "Value")) return false;
    if (action.kind === "BindLocal") loans.bind(writes, node, mode, sources, node);
    else if (action.kind === "Return" && contract !== null) loans.bind(writes, node, mode, returning ?? sources, scope);
    return true;
}

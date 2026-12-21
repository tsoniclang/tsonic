import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { supportsCopy } from "../types/relations.js";
import type { Origin, ResultAccess, ResultBinding } from "../types/origins.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import { writable } from "./members.js";
import { type Action, selectedSignature } from "./operations.js";
import type { Place } from "./places.js";

type Permission = "Read" | "Mut";

export function canCarry(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    storage: TypeId, site: NodeId, reports: mut<Reports>, mode: "Potential" | "BorrowedStorage" = "Potential"): boolean {
    const profile = builder.releases.profile(syntax, bindings, headers, builder, storage, site, reports);
    return profile === null || profile.borrows || (mode === "Potential" && profile.possible);
}

export class Support {
    readonly place: Place;
    readonly site: NodeId;
    readonly carried: boolean;
    readonly exclusive: boolean;

    readonly path: Origin | null;

    constructor(place: Place, site: NodeId, carried: boolean, exclusive: boolean, path: Origin | null = null) {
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

function suffix(outer: Origin | null, inner: Origin | null): boolean {
    if (outer === null || inner === null || outer.fieldCount() === 0) return true;
    const offset = outer.fieldCount() - inner.fieldCount();
    if (offset < 0) return false;
    for (let index: uint32 = 0; index < inner.fieldCount(); index += 1) {
        if (outer.field(index + offset).index() !== inner.field(index).index()) return false;
    }
    return true;
}

class Loan {
    readonly local: NodeId;
    readonly mode: Permission;
    readonly sources: List<Support>;

    constructor(local: NodeId, mode: Permission, sources: List<Support>) {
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

class Demand {
    readonly loan: Loan;
    readonly part: Place | null;

    constructor(loan: Loan, part: Place | null) {
        this.loan = loan;
        this.part = part;
    }
}

class Family {
    binding: Loan | null = null;
    readonly children = new List<Child>();
}

export class Loans {
    private readonly roots = new PairIndex();
    private readonly families = new List<Family>();

    private family(this: mut<Loans>, root: NodeId): mut<Family> {
        const next = this.families.count();
        const prior = this.roots.insert(root.index(), 0, next);
        if (prior === null) this.families.append(new Family());
        return this.families.at(prior ?? next);
    }

    private lookup(root: NodeId): Family | null {
        const position = this.roots.lookup(root.index(), 0);
        return position === null ? null : this.families.at(position);
    }

    exclusive(local: NodeId): boolean { return this.lookup(local)?.binding?.mode === "Mut"; }

    carries(local: NodeId): boolean { return this.lookup(local)?.binding != null; }

    carried(root: NodeId): List<Support> | null {
        return this.lookup(root)?.binding?.sources ?? null;
    }

    bind(this: mut<Loans>, writes: mut<Initialization>, local: NodeId, mode: Permission, sources: List<Support>,
        lifetime: NodeId = local): void {
        const loan = new Loan(local, mode, sources);
        this.family(local).binding = loan;
        for (let slot: uint32 = 0; slot < sources.count(); slot += 1) {
            const source = sources.at(slot);
            if (!source.carried) this.family(source.place.root).children.append(new Child(loan, source.place, source.exclusive, slot));
            writes.grant(local, slot, lifetime);
        }
    }

    require(syntax: Syntax, writes: Initialization, root: NodeId, site: Span, reports: mut<Reports>, part: Place | null = null): boolean {
        const invalid = this.invalid(writes, root, part, site, reports);
        if (invalid === null) return !reports.stopped();
        reports.report(Finding.access("LOAN02", site, syntax.span(invalid)));
        return false;
    }

    invalid(writes: Initialization, root: NodeId, part: Place | null, site: Span, reports: mut<Reports>): NodeId | null {
        const loan = this.lookup(root)?.binding;
        if (loan === undefined || loan === null) return null;
        const pending = new List<Demand>();
        const seen = new PairIndex();
        pending.append(new Demand(loan, part));
        while (pending.count() !== 0) {
            const demand = pending.pop();
            const next = demand.loan;
            if (seen.insert(next.local.index(), demand.part === null ? 0 : demand.part.ordinal + 1, 0) !== null) continue;
            if (!reports.admitWork("access", next.sources.count(), site)) return null;
            for (let index: uint32 = 0; index < next.sources.count(); index += 1) {
                const source = next.sources.at(index);
                if (demand.part !== null && source.path !== null && !reports.admitWork("access", demand.part.depth, site)) return null;
                if (!projects(source.path, demand.part)) continue;
                if (!writes.granted(next.local, index)) return next.local;
                if (source.carried) continue;
                const parent = this.lookup(source.place.root)?.binding;
                if (parent !== null && parent !== undefined) pending.append(new Demand(parent, source.place));
            }
        }
        return null;
    }

    touch(syntax: Syntax, writes: mut<Initialization>, place: Place, exclusive: boolean, site: Span, reports: mut<Reports>): boolean {
        const family = this.lookup(place.root);
        if (family === null) return true;
        if (!this.require(syntax, writes, place.root, site, reports, place)) return false;
        if (!reports.admitWork("access", family.children.count(), site)) return false;
        for (let index: uint32 = 0; index < family.children.count(); index += 1) {
            const child = family.children.at(index);
            if (!exclusive && !child.exclusive) continue;
            if (this.lookup(child.loan.local)?.binding !== child.loan || !writes.holds(child.loan.local, child.slot)) continue;
            if (!reports.admitWork("access", place.depth + child.source.depth, site)) return false;
            if (!place.overlaps(child.source)) continue;
            if (syntax.kind(child.loan.local) === "Using" || syntax.kind(child.loan.local) === "Assign") {
                reports.report(Finding.access("LOAN02", site, syntax.span(child.loan.local)));
                return false;
            }
            writes.expire(child.loan.local, child.slot);
        }
        return true;
    }

    within(syntax: Syntax, owner: NodeId, contract: ResultBinding, sources: List<Support>, site: Span, reports: mut<Reports>,
        field: DeclarationId | null = null): boolean {
        if (!reports.admitWork("access", sources.count(), site)) return false;
        const pending = new List<Support>();
        for (let index: uint32 = 0; index < sources.count(); index += 1) {
            const seen = new PairIndex();
            const source = sources.at(index);
            pending.append(source);
            while (pending.count() !== 0) {
                const current = pending.pop();
                const root = current.place.root;
                if (seen.insert(current.place.ordinal, current.carried ? 1 : 0, 0) !== null) continue;
                let permitted = false;
                if (!reports.admitWork("access", contract.count(), site)) return false;
                for (let position: uint32 = 0; position < contract.count(); position += 1) {
                    const expected = contract.at(position);
                    const parameter = expected.parameter;
                    const input = parameter === null ? owner : syntax.parameter(owner, parameter);
                    if (input.index() !== root.index() || (expected.carried && !current.carried)) continue;
                    if (field !== null && (expected.fieldCount() === 0 || expected.field(0).index() !== field.index())) continue;
                    if (!reports.admitWork("access", source.path?.fieldCount() ?? 0, site)) return false;
                    if (!suffix(expected, source.path)) continue;
                    permitted = true;
                    break;
                }
                if (permitted) continue;
                const loan = this.lookup(root)?.binding;
                if (loan === null || loan === undefined || syntax.kind(root) === "Using") {
                    reports.report(Finding.access("ORIGIN02", site, syntax.span(root)));
                    return false;
                }
                if (!reports.admitWork("access", loan.sources.count(), site)) return false;
                for (let slot: uint32 = 0; slot < loan.sources.count(); slot += 1) {
                    const parent = loan.sources.at(slot);
                    if (!reports.admitWork("access", current.place.depth, site)) return false;
                    if (projects(parent.path, current.place)) pending.append(parent);
                }
            }
        }
        return true;
    }
}

class Requirement {
    readonly node: NodeId;
    readonly mode: Permission;
    readonly required: TypeId | null;

    readonly path: Origin | null;

    constructor(node: NodeId, mode: Permission, required: TypeId | null, path: Origin | null = null) {
        this.path = path;
        this.node = node;
        this.mode = mode;
        this.required = required;
    }
}

function derive(syntax: Syntax, headers: Headers, action: Action, node: NodeId, signature: TypeId, outer: Origin | null,
    contract: ResultBinding, pending: mut<List<Requirement>>, reports: mut<Reports>): boolean {
    if (!reports.admitWork("access", contract.count(), syntax.span(node))) return false;
    for (let next = contract.count(); next > 0; next -= 1) {
        const origin = contract.at(next - 1);
        const parameter = origin.parameter;
        if (outer !== null && !reports.admitWork("access", origin.fieldCount(), syntax.span(node))) return false;
        if (!suffix(outer, origin)) continue;
        const path = outer ?? origin;
        const mode = origin.access === "Mut" && !origin.carried ? "Mut" : "Read";
        if (parameter !== null) {
            const carrier = origin.carried ? headers.types().parameterType(signature, parameter) : null;
            pending.append(new Requirement(syntax.argument(node, parameter), mode, carrier, path));
        } else if (action.kind === "MethodCall") {
            pending.append(new Requirement(action.target.base, mode, origin.carried ? action.type : null, path));
        } else throw new Error("Missing origin receiver");
    }
    return true;
}

function refuse(syntax: Syntax, node: NodeId, reports: mut<Reports>): null {
    reports.report(Finding.access("LOAN01", syntax.span(node), null));
    return null;
}

export function dependencies(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: Headers, builder: mut<BodyBuilder>,
    writes: mut<Initialization>, source: NodeId, permission: Permission, type: TypeId, reports: mut<Reports>, purpose: "Referent" | "Environment" | "Guard" = "Referent"): List<Support> | null {
    const definition = bindings.definition(owner);
    const types = headers.types();
    const environment = purpose === "Environment";
    const sources = new List<Support>();
    const pending = new List<Requirement>();
    pending.append(new Requirement(source, permission, type));
    while (pending.count() !== 0) {
        const demand = pending.pop();
        const node = builder.delivered(syntax, demand.node);
        const site = syntax.span(node);
        if (!reports.admitWork("access", 1, site)) return null;
        const action = builder.action(node);
        if (action === null) return null;
        if (types.kind(action.type) === "Never") continue;
        if (action.kind === "Conditional" || action.kind === "Coalesce") {
            const count = syntax.childCount(node);
            if (action.outcome === "Either" || action.outcome === "Else") {
                pending.append(new Requirement(syntax.child(node, count - 1), demand.mode, demand.required, demand.path));
            }
            if (action.outcome === "Either" || action.outcome === "Then") {
                pending.append(new Requirement(syntax.child(node, count - 2), demand.mode, demand.required, demand.path));
            }
            continue;
        }
        const carrying = (environment || demand.path?.carried === true) && demand.required !== null;
        if (carrying) {
            if (!canCarry(syntax, bindings, headers, builder, action.type, node, reports)) continue;
            if (reports.stopped()) return null;
            if (action.kind === "MoveClosure" || action.kind === "ExplicitMove" || action.kind === "ExplicitCopy") {
                pending.append(new Requirement(syntax.argument(node, 0), demand.mode, demand.required, demand.path));
                continue;
            }
            if (action.kind === "Closure") {
                if (writes.loans?.carries(node)) sources.append(new Support(writes.places().root(node, action.type), node, false, action.captures?.writes === true, demand.path));
                continue;
            }
            if (action.kind === "FunctionValue" || action.kind === "ExternalValue" || action.kind === "ConstantRead"
                || action.kind === "FixedArrayZero" || (action.kind === "Construct" && action.initializer === null)) continue;
            if (action.kind === "FixedArrayElements") {
                const count = syntax.argumentCount(node);
                if (!reports.admitWork("access", count, site)) return null;
                for (let slot = count; slot > 0; slot -= 1) {
                    pending.append(new Requirement(syntax.argument(node, slot - 1), demand.mode, demand.required, demand.path));
                }
                continue;
            }
        }
        const place = writes.locate(syntax, definition, action);
        if (demand.mode === "Mut") {
            if (!writable(syntax, bindings, headers, owner, builder, node)) return refuse(syntax, node, reports);
            if (demand.required !== null && demand.required.index() !== (place?.storage ?? action.type).index()) {
                const kind = types.kind(action.type);
                if (place === null || action.type.index() !== demand.required.index() || kind === "Absence" || kind === "Union"
                    || kind === "Variable" || kind === "Application") return refuse(syntax, node, reports);
                builder.takePayload(demand.node);
            }
        }
        if (place !== null) {
            if (carrying) {
                const retained = writes.loans?.carried(place.root) ?? null;
                if (retained !== null) {
                    if (!reports.admitWork("access", retained.count(), site)) return null;
                    for (let index: uint32 = 0; index < retained.count(); index += 1) {
                        const current = retained.at(index);
                        if (!reports.admitWork("access", place.depth + (current.path?.fieldCount() ?? 0), site)) return null;
                        if (!projects(current.path, place) || !suffix(demand.path, current.path)) continue;
                        sources.append(demand.path === null ? current : new Support(current.place, current.site,
                            current.carried, current.exclusive, demand.path));
                    }
                    continue;
                }
                const kind = syntax.kind(place.root);
                if (kind !== "Parameter" && kind !== "ArrowParameter" && kind !== "Method" && kind !== "Using") continue;
            } else if (action.kind === "LocalCopy" || action.kind === "ParameterCopy" || action.kind === "FieldCopy"
                || action.kind === "IndexCopy" || action.kind === "PayloadCopy" || action.kind === "ReceiverCopy") return refuse(syntax, node, reports);
            sources.append(new Support(place, node, carrying, demand.mode === "Mut", demand.path));
            continue;
        }
        if (action.kind === "FieldRead" || action.kind === "IndexRead" || action.kind === "PayloadRead") {
            pending.append(new Requirement(syntax.child(node, 0), demand.mode, null, demand.path));
            continue;
        }
        const signature = selectedSignature(action);
        if (purpose === "Guard" && demand.mode === "Read" && (action.kind === "ExplicitMove"
            || (signature !== null && types.resultBinding(signature).access === "Value"))) continue;
        if (signature === null) return refuse(syntax, node, reports);
        const contract = types.resultBinding(signature);
        if ((contract.access === "Value" && (!environment || demand.required === null)) || (demand.mode === "Mut" && contract.access !== "Mut")) return refuse(syntax, node, reports);
        if (!derive(syntax, headers, action, node, signature, demand.path, contract, pending, reports)) return null;
    }
    return sources;
}

export function carriedOrigins(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: Headers,
    builder: mut<BodyBuilder>, writes: mut<Initialization>, source: NodeId, reports: mut<Reports>): List<NodeId> | null {
    const action = builder.action(builder.delivered(syntax, source));
    if (action === null) return null;
    const sources = dependencies(syntax, bindings, owner, headers, builder, writes, source, "Read", action.type, reports, "Environment");
    if (sources === null) return null;
    const roots = new List<NodeId>();
    if (sources.count() === 0) return roots;
    const seen = new PairIndex();
    const pending = new List<Support>();
    if (!reports.admitWork("access", sources.count(), syntax.span(source))) return null;
    for (let index = sources.count(); index !== 0; index -= 1) pending.append(sources.at(index - 1));
    while (pending.count() > 0) {
        const current = pending.pop();
        const root = current.place.root;
        if (seen.insert(root.index(), current.carried ? 1 : 0, 0) !== null) continue;
        const kind = syntax.kind(root);
        const parent = writes.loans?.carried(root) ?? null;
        if (parent !== null && (kind === "Arrow" || current.carried)) {
            if (!reports.admitWork("access", parent.count(), syntax.span(source))) return null;
            for (let index = parent.count(); index !== 0; index -= 1) pending.append(parent.at(index - 1));
            continue;
        }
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
    writes: mut<Initialization>, node: NodeId, action: Action, contract: ResultBinding | null, scope: NodeId,
    reports: mut<Reports>): boolean {
    if (action.kind === "Return" && syntax.childCount(node) === 0) return true;
    let field: DeclarationId | null = null;
    let storage = action.type;
    if (writes.owner !== null && (action.kind === "InitializeField" || action.kind === "ConditionalFieldWrite")) {
        const left = builder.action(syntax.ungroup(syntax.child(node, 0)));
        if (left?.kind === "FieldPlace" && left.place?.root.index() === scope.index() && left.place.depth === 1) {
            field = action.field;
            storage = left.storage;
            contract = headers.types().resultBinding(headers.callableType(owner));
        }
    }
    if (action.kind !== "BindLocal" && contract === null) return true;
    const access: ResultAccess = field !== null ? headers.loanAccess(bindings, syntax.fieldType(bindings.definition(field)))
        : action.kind === "BindLocal" ? action.access : contract?.access ?? "Value";
    if (field !== null && action.kind === "ConditionalFieldWrite" && access !== "Value") {
        reports.report(Finding.access("LOAN01", syntax.span(node), syntax.span(bindings.nameNode(field))));
        return false;
    }
    const operand = action.kind === "Return" || action.kind === "BindLocal" || field !== null
        ? syntax.child(node, syntax.childCount(node) - 1) : node;
    const sourceAction = builder.action(syntax.ungroup(operand));
    const environment = access === "Value" && sourceAction !== null && canCarry(syntax, bindings, headers, builder, sourceAction.type, operand, reports);
    if (reports.stopped()) return false;
    if (access === "Value" && !environment) return true;
    const sources = dependencies(syntax, bindings, owner, headers, builder, writes, operand, access === "Value" ? "Read" : access,
        storage, reports, environment ? "Environment" : "Referent");
    if (sources === null) return false;
    if (environment && sources.count() === 0) return true;
    const loans = writes.loans ??= new Loans();
    if (contract !== null && !loans.within(syntax, scope, contract, sources, syntax.span(operand), reports, field)) return false;
    let mode: Permission = access === "Mut" ? "Mut" : "Read";
    if (environment) {
        for (let index: uint32 = 0; index < sources.count(); index += 1) {
            const source = sources.at(index);
            if (!loans.exclusive(source.place.root) || syntax.kind(source.place.root) !== "Arrow") continue;
            if (contract !== null || syntax.kind(node) === "Const") {
                reports.report(Finding.access("ARROW02", syntax.span(operand), syntax.span(source.place.root)));
                return false;
            }
            mode = "Mut";
        }
    }
    if (!writes.live()) return true;
    for (let index: uint32 = 0; index < sources.count(); index += 1) {
        const source = sources.at(index);
        if (source.carried) continue;
        if (!loans.touch(syntax, writes, source.place, source.exclusive, syntax.span(operand), reports)) return false;
        if (source.exclusive && !writes.invalidate(source.place, true, syntax.span(operand), reports)) return false;
    }
    if (action.kind === "BindLocal") loans.bind(writes, node, mode, sources);
    else if (field !== null || (action.kind === "Return" && contract !== null)) loans.bind(writes, node, mode, sources, scope);
    return true;
}

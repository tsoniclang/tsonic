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
import type { ResultAccess, ResultBinding } from "../types/origins.js";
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

    constructor(place: Place, site: NodeId, carried: boolean, exclusive: boolean) {
        this.place = place;
        this.site = site;
        this.carried = carried;
        this.exclusive = exclusive;
    }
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

    constructor(loan: Loan, source: Place, exclusive: boolean) {
        this.exclusive = exclusive;
        this.loan = loan;
        this.source = source;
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

    bind(this: mut<Loans>, writes: mut<Initialization>, local: NodeId, mode: Permission, sources: List<Support>): void {
        const loan = new Loan(local, mode, sources);
        this.family(local).binding = loan;
        for (let slot: uint32 = 0; slot < sources.count(); slot += 1) {
            const source = sources.at(slot);
            if (!source.carried) this.family(source.place.root).children.append(new Child(loan, source.place, source.exclusive));
        }
        writes.grant(local);
    }

    require(syntax: Syntax, writes: Initialization, root: NodeId, site: Span, reports: mut<Reports>): boolean {
        const loan = this.lookup(root)?.binding;
        if (loan === undefined || loan === null) return true;
        const pending = new List<Loan>();
        const seen = new PairIndex();
        pending.append(loan);
        while (pending.count() !== 0) {
            const next = pending.pop();
            if (seen.insert(next.local.index(), 0, 0) !== null) continue;
            if (!writes.granted(next.local)) {
                reports.report(Finding.access("LOAN02", site, syntax.span(next.local)));
                return false;
            }
            if (!reports.admitWork("access", next.sources.count(), site)) return false;
            for (let index: uint32 = 0; index < next.sources.count(); index += 1) {
                const source = next.sources.at(index);
                if (source.carried) continue;
                const parent = this.lookup(source.place.root)?.binding;
                if (parent !== null && parent !== undefined) pending.append(parent);
            }
        }
        return true;
    }

    touch(syntax: Syntax, writes: mut<Initialization>, place: Place, exclusive: boolean, site: Span, reports: mut<Reports>): boolean {
        const family = this.lookup(place.root);
        if (family === null) return true;
        if (!this.require(syntax, writes, place.root, site, reports)) return false;
        if (!reports.admitWork("access", family.children.count(), site)) return false;
        for (let index: uint32 = 0; index < family.children.count(); index += 1) {
            const child = family.children.at(index);
            if (!exclusive && !child.exclusive) continue;
            if (this.lookup(child.loan.local)?.binding !== child.loan || !writes.granted(child.loan.local)) continue;
            if (!reports.admitWork("access", place.depth + child.source.depth, site)) return false;
            if (!place.overlaps(child.source)) continue;
            if (syntax.kind(child.loan.local) === "Using") {
                reports.report(Finding.access("LOAN02", site, syntax.span(child.loan.local)));
                return false;
            }
            writes.expire(child.loan.local);
        }
        return true;
    }

    within(syntax: Syntax, owner: NodeId, contract: ResultBinding, sources: List<Support>, site: Span, reports: mut<Reports>): boolean {
        if (!reports.admitWork("access", contract.count() + sources.count(), site)) return false;
        const permitted = new PairIndex();
        for (let index: uint32 = 0; index < contract.count(); index += 1) {
            const parameter = contract.at(index).parameter;
            const root = parameter === null ? owner : syntax.parameter(owner, parameter);
            permitted.insert(root.index(), 0, 0);
        }
        const seen = new PairIndex();
        const pending = new List<NodeId>();
        for (let index: uint32 = 0; index < sources.count(); index += 1) pending.append(sources.at(index).place.root);
        while (pending.count() !== 0) {
            const root = pending.pop();
            if (permitted.lookup(root.index(), 0) !== null || seen.insert(root.index(), 0, 0) !== null) continue;
            const loan = this.lookup(root)?.binding;
            if (loan === null || loan === undefined || syntax.kind(root) === "Using") {
                reports.report(Finding.access("ORIGIN02", site, syntax.span(root)));
                return false;
            }
            if (!reports.admitWork("access", loan.sources.count(), site)) return false;
            for (let slot: uint32 = 0; slot < loan.sources.count(); slot += 1) pending.append(loan.sources.at(slot).place.root);
        }
        return true;
    }
}

class Requirement {
    readonly node: NodeId;
    readonly mode: Permission;
    readonly required: TypeId | null;

    constructor(node: NodeId, mode: Permission, required: TypeId | null) {
        this.node = node;
        this.mode = mode;
        this.required = required;
    }
}

function derive(syntax: Syntax, headers: Headers, action: Action, node: NodeId, signature: TypeId,
    contract: ResultBinding, pending: mut<List<Requirement>>,
    reports: mut<Reports>): boolean {
    if (!reports.admitWork("access", contract.count(), syntax.span(node))) return false;
    const access = contract.access === "Value" ? "Read" : contract.access;
    for (let next = contract.count(); next > 0; next -= 1) {
        const parameter = contract.at(next - 1).parameter;
        if (parameter !== null) {
            const types = headers.types();
            const carrier = types.parameterAccess(signature, parameter) === "OwnedArgument" ? types.parameterType(signature, parameter) : null;
            pending.append(new Requirement(syntax.argument(node, parameter), access, carrier));
        } else if (action.kind === "MethodCall") {
            pending.append(new Requirement(action.target.base, access, action.target.access === "Owned" ? action.type : null));
        }
        else throw new Error("Missing origin receiver");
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
            pending.append(new Requirement(syntax.child(node, count - 1), demand.mode, demand.required));
            const other = syntax.child(node, count - 2);
            if (action.kind !== "Coalesce" || types.kind(action.present) !== "Never") {
                pending.append(new Requirement(other, demand.mode, demand.required));
            }
            continue;
        }
        const carrying = environment && demand.required !== null;
        if (carrying) {
            if (!canCarry(syntax, bindings, headers, builder, action.type, node, reports)) continue;
            if (reports.stopped()) return null;
            if (action.kind === "MoveClosure" || action.kind === "ExplicitMove" || action.kind === "ExplicitCopy") {
                pending.append(new Requirement(syntax.argument(node, 0), demand.mode, demand.required));
                continue;
            }
            if (action.kind === "Closure") {
                if (writes.loans?.carries(node)) sources.append(new Support(writes.places().root(node, action.type), node, false, action.captures?.writes === true));
                continue;
            }
            if (action.kind === "FunctionValue" || action.kind === "ExternalValue" || action.kind === "ConstantRead"
                || action.kind === "FixedArrayZero" || (action.kind === "Construct" && action.initializer === null)) continue;
            if (action.kind === "FixedArrayElements") {
                const count = syntax.argumentCount(node);
                if (!reports.admitWork("access", count, site)) return null;
                for (let slot = count; slot > 0; slot -= 1) {
                    pending.append(new Requirement(syntax.argument(node, slot - 1), demand.mode, demand.required));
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
                    for (let index: uint32 = 0; index < retained.count(); index += 1) sources.append(retained.at(index));
                    continue;
                }
                const kind = syntax.kind(place.root);
                if (kind !== "Parameter" && kind !== "ArrowParameter" && kind !== "Method" && kind !== "Using") continue;
            } else if (action.kind === "LocalCopy" || action.kind === "ParameterCopy" || action.kind === "FieldCopy"
                || action.kind === "IndexCopy" || action.kind === "PayloadCopy" || action.kind === "ReceiverCopy") return refuse(syntax, node, reports);
            sources.append(new Support(place, node, carrying, demand.mode === "Mut"));
            continue;
        }
        if (action.kind === "FieldRead" || action.kind === "IndexRead" || action.kind === "PayloadRead") {
            pending.append(new Requirement(syntax.child(node, 0), demand.mode, null));
            continue;
        }
        const signature = selectedSignature(action);
        if (purpose === "Guard" && demand.mode === "Read" && (action.kind === "ExplicitMove"
            || (signature !== null && types.resultBinding(signature).access === "Value"))) continue;
        if (signature === null) return refuse(syntax, node, reports);
        const contract = types.resultBinding(signature);
        if ((contract.access === "Value" && (!environment || demand.required === null)) || (demand.mode === "Mut" && contract.access !== "Mut")) return refuse(syntax, node, reports);
        if (!derive(syntax, headers, action, node, signature, contract, pending, reports)) return null;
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
    if (action.kind !== "BindLocal" && contract === null) return true;
    const access: ResultAccess = action.kind === "BindLocal" ? action.access : contract?.access ?? "Value";
    const operand = action.kind === "Return" || action.kind === "BindLocal" ? syntax.child(node, syntax.childCount(node) - 1) : node;
    const sourceAction = builder.action(syntax.ungroup(operand));
    const environment = access === "Value" && sourceAction !== null && canCarry(syntax, bindings, headers, builder, sourceAction.type, operand, reports);
    if (reports.stopped()) return false;
    if (access === "Value" && !environment) return true;
    const sources = dependencies(syntax, bindings, owner, headers, builder, writes, operand, access === "Value" ? "Read" : access,
        action.type, reports, environment ? "Environment" : "Referent");
    if (sources === null) return false;
    if (environment && sources.count() === 0) return true;
    const loans = writes.loans ??= new Loans();
    if (contract !== null && !loans.within(syntax, scope, contract, sources, syntax.span(operand), reports)) return false;
    let mode: Permission = access === "Mut" ? "Mut" : "Read";
    if (environment) {
        for (let index: uint32 = 0; index < sources.count(); index += 1) {
            const source = sources.at(index);
            if (!loans.exclusive(source.place.root)) continue;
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
    if (action.kind === "BindLocal" || (action.kind === "Return" && contract !== null)) loans.bind(writes, node, mode, sources);
    return true;
}

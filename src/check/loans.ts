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

class Loan {
    readonly local: NodeId;
    readonly mode: Permission;
    readonly sources: List<Place>;

    constructor(local: NodeId, mode: Permission, sources: List<Place>) {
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

    bind(this: mut<Loans>, writes: mut<Initialization>, local: NodeId, mode: Permission, sources: List<Place>,
        exclusive: List<boolean> | null = null): void {
        const loan = new Loan(local, mode, sources);
        this.family(local).binding = loan;
        for (let slot: uint32 = 0; slot < sources.count(); slot += 1) {
            const source = sources.at(slot);
            this.family(source.root).children.append(new Child(loan, source, exclusive === null ? mode === "Mut" : exclusive.at(slot)));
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
                const parent = this.lookup(next.sources.at(index).root)?.binding;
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

    within(syntax: Syntax, owner: NodeId, contract: ResultBinding, sources: List<Place>, site: Span, reports: mut<Reports>): boolean {
        if (!reports.admitWork("access", contract.count() + sources.count(), site)) return false;
        const permitted = new PairIndex();
        for (let index: uint32 = 0; index < contract.count(); index += 1) {
            const parameter = contract.at(index).parameter;
            const root = parameter === null ? owner : syntax.parameter(owner, parameter);
            permitted.insert(root.index(), 0, 0);
        }
        const seen = new PairIndex();
        const pending = new List<NodeId>();
        for (let index: uint32 = 0; index < sources.count(); index += 1) pending.append(sources.at(index).root);
        while (pending.count() !== 0) {
            const root = pending.pop();
            if (permitted.lookup(root.index(), 0) !== null || seen.insert(root.index(), 0, 0) !== null) continue;
            const loan = this.lookup(root)?.binding;
            if (loan === null || loan === undefined || syntax.kind(root) === "Using") {
                reports.report(Finding.access("ORIGIN02", site, syntax.span(root)));
                return false;
            }
            if (!reports.admitWork("access", loan.sources.count(), site)) return false;
            for (let slot: uint32 = 0; slot < loan.sources.count(); slot += 1) pending.append(loan.sources.at(slot).root);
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

function derive(syntax: Syntax, action: Action, node: NodeId, contract: ResultBinding, pending: mut<List<Requirement>>,
    reports: mut<Reports>): boolean {
    if (!reports.admitWork("access", contract.count(), syntax.span(node))) return false;
    const access = contract.access === "Value" ? "Read" : contract.access;
    for (let next = contract.count(); next > 0; next -= 1) {
        const parameter = contract.at(next - 1).parameter;
        if (parameter !== null) pending.append(new Requirement(syntax.argument(node, parameter), access, null));
        else if (action.kind === "MethodCall") pending.append(new Requirement(action.target.base, access, null));
        else throw new Error("Missing origin receiver");
    }
    return true;
}

function refuse(syntax: Syntax, node: NodeId, reports: mut<Reports>): null {
    reports.report(Finding.access("LOAN01", syntax.span(node), null));
    return null;
}

export function dependencies(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: Headers, builder: mut<BodyBuilder>,
    writes: mut<Initialization>, source: NodeId, permission: Permission, type: TypeId, reports: mut<Reports>, purpose: "Referent" | "Environment" | "Guard" = "Referent"): List<Place> | null {
    const definition = bindings.definition(owner);
    const types = headers.types();
    const environment = purpose === "Environment";
    const sources = new List<Place>();
    const pending = new List<Requirement>();
    pending.append(new Requirement(source, permission, type));
    while (pending.count() !== 0) {
        const demand = pending.pop();
        const node = syntax.ungroup(demand.node);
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
        if (environment && demand.required !== null) {
            if (action.kind === "MoveClosure" || action.kind === "ExplicitMove") {
                pending.append(new Requirement(syntax.argument(node, 0), demand.mode, demand.required));
                continue;
            }
            if (action.kind === "Closure") {
                if (writes.loans?.carries(node)) sources.append(writes.places().root(node, action.type));
                continue;
            }
            if (action.kind === "FunctionValue") continue;
            if (action.kind === "LocalRead" && !writes.loans?.carries(action.local)
                && syntax.kind(action.local) !== "ArrowParameter") continue;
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
            if (action.kind === "LocalCopy" || action.kind === "ParameterCopy" || action.kind === "FieldCopy"
                || action.kind === "IndexCopy" || action.kind === "PayloadCopy" || action.kind === "ReceiverCopy") return refuse(syntax, node, reports);
            sources.append(place);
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
        if (!derive(syntax, action, node, contract, pending, reports)) return null;
    }
    return sources;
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
    const environment = access === "Value" && sourceAction !== null && headers.types().kind(sourceAction.type) === "Callable";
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
            if (!loans.exclusive(source.root)) continue;
            if (contract !== null || syntax.kind(node) === "Const") {
                reports.report(Finding.access("ARROW02", syntax.span(operand), syntax.span(source.root)));
                return false;
            }
            mode = "Mut";
        }
    }
    if (!writes.live()) return true;
    for (let index: uint32 = 0; index < sources.count(); index += 1) {
        const source = sources.at(index);
        if (!loans.touch(syntax, writes, source, access === "Mut", syntax.span(operand), reports)) return false;
        if (access === "Mut" && !writes.invalidate(source, true, syntax.span(operand), reports)) return false;
    }
    if (action.kind === "BindLocal" || (action.kind === "Return" && contract !== null)) loans.bind(writes, node, mode, sources);
    return true;
}

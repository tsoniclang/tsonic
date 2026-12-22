import { is, type owned, move, Error, type mut, type uint32 } from "../platform/core.js";
import { TypeApplication, TypeSequence, GroupedType, UnionType, FunctionType } from "../syntax/type-syntax.js";
import { type Primitive, typeNameRole, primitiveSelfType } from "../syntax/leaves.js";
import { Identifier } from "../syntax/production.js";
import { Arrow } from "../syntax/expression.js";
import { sequenceOriginMap } from "../syntax/declaration-roles.js";
import { Constructor, Routine, Field } from "../syntax/declaration.js";
import { parameters as inputRange } from "../names/inputs.js";
import { type TypeId, type ParameterList, type PassingMode } from "../types/type-rows.js";
import { Provider, type LoanPath, mutableMode, readMode, valueMode, type ResultMode, ResultBinding,
    type ResultBindingId } from "../types/origins.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { chargeHeaders } from "../diagnostics/dimensions.js";
import { issueORIGIN01 } from "../diagnostics/codes.js";
import { kindApplication, kindCallable, kindFixedArray, kindInterface, kindNominal, kindUnion, kindVariable } from "../types/domains.js";
import { type NodeList } from "../syntax/node.js";
import type { Bindings } from "../names/scopes.js";
import { inputDepth } from "../types/origin-projection.js";
import { loanPaths } from "./origin-paths.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { rowAt, rowCount } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";

export function conventionRoot(syntax: Syntax, annotation: NodeId): NodeId {
    let root = annotation;
    while (is<GroupedType>(syntax.production(root))) root = syntax.child(root, 0);
    return root;
}

export class LoanPositions {
    private positions: PairIndex;

    constructor() {
        this.positions = new PairIndex();
    }

    authorize(this: mut<LoanPositions>, syntax: Syntax, bindings: Bindings, annotation: NodeId, result: boolean): void {
        const application = conventionRoot(syntax, annotation);
        if (!is<TypeApplication>(syntax.production(application))) return;
        const role = bindings.coreType(syntax.child(application, 0));
        if (role !== null && role.isOriginContract()) {
            if (result) this.positions.insert(application.position, 0, 2);
            return;
        }
        if (role === null || (!role.isBorrowAccess() && !role.isMutableAccess())) return;
        this.positions.insert(application.position, 0, result ? 1 : 0);
    }

    permits(syntax: Syntax, application: NodeId): boolean {
        const qualified = this.positions.lookup(application.position, 0);
        if (qualified === null) return false;
        const count = syntax.childCount(application);
        return qualified === 2 ? count === 3 : count === 2 || (count === 3 && qualified === 1);
    }

    access(syntax: Syntax, bindings: Bindings, annotation: NodeId): ResultMode {
        const application = conventionRoot(syntax, annotation);
        const position = this.positions.lookup(application.position, 0);
        if (position === null || position === 2) return valueMode;
        const binding = bindings.coreType(syntax.child(application, 0));
        return binding !== null && binding.isMutableAccess() ? mutableMode : readMode;
    }
}

function invalid(syntax: Syntax, site: NodeId, reports: mut<Reports>): null {
    reports.report(Finding.plain(issueORIGIN01, syntax.span(site), null));
    return null;
}

class OriginMaps {
    private matched: PairIndex;
    private terms: PairIndex;
    private maps: PairIndex;
    private entries: NodeList;

    constructor() {
        this.matched = new PairIndex();
        this.terms = new PairIndex();
        this.maps = new PairIndex();
        this.entries = new IdList<Node>();
    }

    select(this: mut<OriginMaps>, syntax: Syntax, bindings: Bindings, term: NodeId, field: DeclarationId,
        reports: mut<Reports>): NodeId | null {
        const owner = bindings.parent(field);
        if (owner === null) throw new Error("Missing origin field owner");
        if (this.maps.insert(term.position, 0, 0) === null) {
            const count = syntax.childCount(term);
            if (!reports.admitWork(chargeHeaders, count, syntax.span(term))) return null;
            if (count === 0) return invalid(syntax, term, reports);
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                const entry = syntax.child(term, slot);
                const name = syntax.child(entry, 0);
                const found = bindings.instanceMember(owner, name);
                if (found === null || !is<Field>(syntax.production(bindings.definition(found)))
                    || this.terms.insert(term.position, found.position, entry.position) !== null) return invalid(syntax, name, reports);
                this.entries.append(entry);
            }
        }
        const entry = this.terms.lookup(term.position, field.position);
        if (entry === null) return null;
        this.matched.insert(entry, 0, 0);
        return conventionRoot(syntax, syntax.child(new Id<Node>(entry), 1));
    }

    complete(syntax: Syntax, reports: mut<Reports>): boolean {
        if (this.entries.count() === this.matched.count()) return true;
        for (let index: uint32 = 0; index < this.entries.count(); index += 1) {
            const entry = this.entries.at(index);
            if (this.matched.lookup(entry.position, 0) === null) {
                invalid(syntax, syntax.child(entry, 0), reports);
                return false;
            }
        }
        return true;
    }
}

function possible(syntax: Syntax, bindings: Bindings, types: Types, input: TypeId, site: NodeId,
    reports: mut<Reports>): boolean {
    const kind = types.kind(input);
    if (kind.same(kindCallable) || kind.same(kindInterface) || kind.same(kindApplication) || kind.same(kindVariable)) return true;
    if (!kind.same(kindNominal) && !kind.same(kindFixedArray) && !kind.same(kindUnion)) return false;
    const annotation = syntax.childCount(site) < 2 ? null : syntax.child(site, 1);
    if (annotation === null) return true;
    const leaves = loanPaths(syntax, bindings, annotation, null, types.layouts, reports);
    return leaves !== null && rowCount(leaves) > 0;
}

function eligible(receiver: PassingMode | null, parameters: ParameterList, slot: uint32,
    access: ResultMode, transferable: PairIndex): boolean {
    if (transferable.lookup(slot, 0) !== null) return true;
    const mode = slot === 0 ? receiver : parameters.access(slot - 1);
    return mode !== null && (mode.mutable() || (mode.read() && !access.mutable()));
}

function choose(syntax: Syntax, bindings: Bindings, types: Types, owner: DeclarationId | null,
    signature: NodeId, annotation: NodeId, path: LoanPath,
    term: NodeId | null, receiver: PassingMode | null, parameters: ParameterList, transferable: PairIndex,
    origins: mut<ResultBinding>, reports: mut<Reports>): boolean {
    const count = parameters.types().count();
    if (!reports.admitWork(chargeHeaders, count + 1, syntax.span(annotation))) return false;
    let chosen = new PairIndex();
    if (term !== null) {
        const end = syntax.subtreeEnd(term);
        if (!reports.admitWork(chargeHeaders, end - term.position, syntax.span(term))) return false;
        for (let position = term.position; position < end; position += 1) {
            const leaf = new Id<Node>(position);
            const kind = syntax.production(leaf);
            if (is<GroupedType>(kind) || is<UnionType>(kind)) continue;
            const parameter = (is<Identifier>(kind) && kind.role.same(typeNameRole)) ? bindings.originParameter(signature, leaf) : null;
            const slot: uint32 = parameter === null ? 0 : parameter + 1;
            if ((!(is<Primitive>(kind) && kind.same(primitiveSelfType)) && parameter === null) || !eligible(receiver, parameters, slot, path.access, transferable)
                || chosen.insert(slot, 0, position) !== null) {
                invalid(syntax, leaf, reports);
                return false;
            }
        }
    }
    const first = origins.count();
    for (let slot: uint32 = 0; slot <= count; slot += 1) {
        if (term === null ? eligible(receiver, parameters, slot, path.access, transferable) : chosen.lookup(slot, 0) !== null) {
            const carried = transferable.lookup(slot, 0) !== null;
            if (carried && !reports.admitWork(chargeHeaders, path.fields.count(), syntax.span(annotation))) return false;
            const depth = carried ? inputDepth(types, owner, path.fields, path.shape, slot === 0 ? null : parameters.types().at(slot - 1)) : null;
            const width = path.fields.count();
            if (width !== 0) {
                if (first === origins.count() && !reports.admitWork(chargeHeaders, width, syntax.span(annotation))) return false;
                if (!reports.admitWork(chargeHeaders, width, syntax.span(annotation))) return false;
            }
            const source = new Provider(slot === 0 ? null : slot - 1, carried, depth);
            origins.append(first, path.fields, source, path.access, path.shape);
        }
    }
    const added = origins.count() - first;
    if (term === null && added === 0 && path.access.value()) return true;
    if (added !== 0 && (term !== null || added === 1)) return true;
    invalid(syntax, annotation, reports);
    return false;
}

function written(syntax: Syntax, positions: LoanPositions, annotation: NodeId): NodeId | null {
    const application = conventionRoot(syntax, annotation);
    return positions.permits(syntax, application) && syntax.childCount(application) === 3
        ? conventionRoot(syntax, syntax.child(application, 2)) : null;
}

export function resultBinding(syntax: Syntax, bindings: Bindings, types: mut<Types>, positions: LoanPositions,
    signature: NodeId, receiver: PassingMode | null, parameters: ParameterList, result: TypeId,
    owner: DeclarationId | null, reports: mut<Reports>): ResultBindingId | null {
    const kind = syntax.production(signature);
    const constructing = is<Constructor>(kind);
    const inputs = inputRange(syntax, signature);
    if (inputs === null) throw new Error("Expected callable");
    let annotation: NodeId | null = null;
    if (is<Constructor>(kind)) annotation = signature;
    if (is<Arrow>(kind) && kind.annotation !== null) annotation = kind.annotation.of(signature);
    if (is<Routine>(kind)) annotation = kind.result.of(signature);
    if (is<FunctionType>(kind)) annotation = kind.result.of(signature);
    if (annotation === null) throw new Error("Missing declared result");
    const access = constructing ? valueMode : positions.access(syntax, bindings, annotation);
    const term = constructing ? null : written(syntax, positions, annotation);
    const form = types.kind(result);
    if (access.value() && !constructing && !form.same(kindCallable) && !form.same(kindUnion) && !form.same(kindVariable)
        && !form.same(kindApplication) && !form.same(kindInterface) && !form.same(kindNominal) && !form.same(kindFixedArray)) {
        return term === null ? types.ownedBinding() : invalid(syntax, annotation, reports);
    }
    const paths = loanPaths(syntax, bindings, annotation, constructing ? owner : null, types.layouts, reports);
    if (paths === null) return null;
    if (rowCount(paths) === 0) return term === null ? types.ownedBinding() : invalid(syntax, annotation, reports);
    let transferable = new PairIndex();
    const count = parameters.types().count();
    if (!reports.admitWork(chargeHeaders, count, syntax.span(annotation))) return null;
    if (receiver !== null && receiver.owned() && owner !== null) {
        const fields = loanPaths(syntax, bindings, signature, owner, types.layouts, reports);
        if (fields === null) return null;
        if (rowCount(fields) !== 0) transferable.insert(0, 0, 0);
    }
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        if (parameters.access(slot).owned()
            && possible(syntax, bindings, types, parameters.types().at(slot), syntax.child(signature, inputs.first + slot), reports)) {
            transferable.insert(slot + 1, 0, 0);
        }
        if (reports.stopped()) return null;
    }
    let maps = new OriginMaps();
    let origins = new ResultBinding(access);
    for (let index: uint32 = 0; index < rowCount(paths); index += 1) {
        const path = rowAt(paths, index);
        let source = annotation;
        if (constructing) {
            const field = bindings.definition(path.fields.at(0));
            const data = syntax.production(field);
            if (!is<Field>(data)) throw new Error("Missing stored origin");
            source = data.annotation.of(field);
        }
        let selected = constructing ? written(syntax, positions, source) : term;
        const start: uint32 = constructing ? 1 : 0;
        for (let step: uint32 = start; step < path.fields.count() && selected !== null; step += 1) {
            const item = syntax.production(selected);
            if (!is<TypeSequence>(item) || !item.role.same(sequenceOriginMap)) break;
            selected = maps.select(syntax, bindings, selected, path.fields.at(step), reports);
            if (reports.stopped()) return null;
        }
        if (!choose(syntax, bindings, types, owner, signature, source, path, selected, receiver, parameters, transferable, origins, reports)) return null;
    }
    if (!maps.complete(syntax, reports)) return null;
    return types.internBinding(move(origins));
}

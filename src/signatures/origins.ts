import { chargeHeaders } from "../model/charges.js";
import { issueORIGIN01 } from "../model/codes.js";
import { kindApplication, kindCallable, kindFixedArray, kindInterface, kindNominal, kindUnion, kindVariable } from "../model/type-kinds.js";
import { formArrow, formConstructor, formField, formGroupedType, formOriginMap, formSelfType, formTypeApplication,
    formTypeName, formUnionType } from "../syntax/forms.js";
import { NodeList } from "../model/id-lists.js";
import type { Bindings } from "../binding/scopes.js";
import { loanPaths, type LoanPath } from "./origin-paths.js";
import { type DeclarationId, NodeId, sameDeclarationId, type TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { move, Error, type mut, type uint32 } from "../platform/core.js";
import { rowAt, rowCount } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import type { ParameterList, PassingMode } from "../types/type-rows.js";
import type { Types } from "../types/formation.js";
import { mutableMode, readMode, valueMode, type ResultMode, ResultBinding, type ResultBindingId } from "../types/origins.js";

export function conventionRoot(syntax: Syntax, annotation: NodeId): NodeId {
    let root = annotation;
    while (syntax.kind(root).same(formGroupedType)) root = syntax.child(root, 0);
    return root;
}

export class LoanPositions {
    private positions: PairIndex;

    constructor() {
        this.positions = new PairIndex();
    }

    authorize(this: mut<LoanPositions>, syntax: Syntax, bindings: Bindings, annotation: NodeId, result: boolean): void {
        const application = conventionRoot(syntax, annotation);
        if (!syntax.kind(application).same(formTypeApplication)) return;
        const role = bindings.coreType(syntax.child(application, 0));
        if (role !== null && role.isOriginContract()) {
            if (result) this.positions.insert(application.index(), 0, 2);
            return;
        }
        if (role === null || (!role.isBorrowAccess() && !role.isMutableAccess())) return;
        this.positions.insert(application.index(), 0, result ? 1 : 0);
    }

    permits(syntax: Syntax, application: NodeId): boolean {
        const qualified = this.positions.lookup(application.index(), 0);
        if (qualified === null) return false;
        const count = syntax.childCount(application);
        return qualified === 2 ? count === 3 : count === 2 || (count === 3 && qualified === 1);
    }

    access(syntax: Syntax, bindings: Bindings, annotation: NodeId): ResultMode {
        const application = conventionRoot(syntax, annotation);
        const position = this.positions.lookup(application.index(), 0);
        if (position === null || position === 2) return valueMode;
        const binding = bindings.coreType(syntax.child(application, 0));
        return binding !== null && binding.isMutableAccess() ? mutableMode : readMode;
    }
}

function invalid(syntax: Syntax, site: NodeId, reports: mut<Reports>): null {
    reports.report(Finding.access(issueORIGIN01, syntax.span(site), null));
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
        this.entries = new NodeList();
    }

    select(this: mut<OriginMaps>, syntax: Syntax, bindings: Bindings, term: NodeId, field: DeclarationId,
        reports: mut<Reports>): NodeId | null {
        const owner = bindings.parent(field);
        if (owner === null) throw new Error("Missing origin field owner");
        if (this.maps.insert(term.index(), 0, 0) === null) {
            const count = syntax.childCount(term);
            if (!reports.admitWork(chargeHeaders.work, count, syntax.span(term))) return null;
            if (count === 0) return invalid(syntax, term, reports);
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                const entry = syntax.child(term, slot);
                const name = syntax.child(entry, 0);
                const found = bindings.instanceMember(owner, name);
                if (found === null || !syntax.kind(bindings.definition(found)).same(formField)
                    || this.terms.insert(term.index(), found.index(), entry.index()) !== null) return invalid(syntax, name, reports);
                this.entries.append(entry);
            }
        }
        const entry = this.terms.lookup(term.index(), field.index());
        if (entry === null) return null;
        this.matched.insert(entry, 0, 0);
        return conventionRoot(syntax, syntax.child(new NodeId(entry), 1));
    }

    complete(syntax: Syntax, reports: mut<Reports>): boolean {
        if (this.entries.count() === this.matched.count()) return true;
        for (let index: uint32 = 0; index < this.entries.count(); index += 1) {
            const entry = this.entries.at(index);
            if (this.matched.lookup(entry.index(), 0) === null) {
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
    const leaves = loanPaths(syntax, bindings, annotation, null, types.layouts, null, reports);
    return leaves !== null && rowCount(leaves) > 0;
}

function eligible(receiver: PassingMode | null, parameters: ParameterList, slot: uint32,
    access: ResultMode, transferable: PairIndex): boolean {
    if (transferable.lookup(slot, 0) !== null) return true;
    const mode = slot === 0 ? receiver : parameters.access(slot - 1);
    return mode !== null && (mode.mutable() || (mode.read() && !access.mutable()));
}

function inputDepth(bindings: Bindings, types: Types, receiver: DeclarationId | null, path: LoanPath, input: TypeId | null): uint32 | null {
    let owner = receiver;
    if (input !== null) {
        const kind = types.kind(input);
        if (!kind.same(kindNominal)) {
            return path.shape.subtree() && (kind.same(kindVariable) || kind.same(kindApplication)) ? 0 : null;
        }
        owner = types.nominalOwner(input);
    }
    if (owner === null) return null;
    const length = path.fields.count();
    for (let index: uint32 = 0; index < length; index += 1) {
        if (sameDeclarationId(bindings.parent(path.fields.at(index)), owner)) return length - index;
    }
    return null;
}

function choose(syntax: Syntax, bindings: Bindings, types: Types, owner: DeclarationId | null,
    signature: NodeId, annotation: NodeId, path: LoanPath,
    term: NodeId | null, receiver: PassingMode | null, parameters: ParameterList, transferable: PairIndex,
    origins: mut<ResultBinding>, reports: mut<Reports>): boolean {
    const count = parameters.types().count();
    if (!reports.admitWork(chargeHeaders.work, count + 1, syntax.span(annotation))) return false;
    let chosen = new PairIndex();
    if (term !== null) {
        const end = syntax.subtreeEnd(term);
        if (!reports.admitWork(chargeHeaders.work, end - term.index(), syntax.span(term))) return false;
        for (let position = term.index(); position < end; position += 1) {
            const leaf = new NodeId(position);
            const kind = syntax.kind(leaf);
            if (kind.same(formGroupedType) || kind.same(formUnionType)) continue;
            const parameter = kind.same(formTypeName) ? bindings.originParameter(signature, leaf) : null;
            const slot: uint32 = parameter === null ? 0 : parameter + 1;
            if ((!kind.same(formSelfType) && parameter === null) || !eligible(receiver, parameters, slot, path.access, transferable)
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
            if (carried && !reports.admitWork(chargeHeaders.work, path.fields.count(), syntax.span(annotation))) return false;
            const depth = carried ? inputDepth(bindings, types, owner, path, slot === 0 ? null : parameters.types().at(slot - 1)) : null;
            const width = path.fields.count();
            if (width !== 0) {
                if (first === origins.count() && !reports.admitWork(chargeHeaders.work, width, syntax.span(annotation))) return false;
                if (!reports.admitWork(chargeHeaders.work, width, syntax.span(annotation))) return false;
            }
            origins.append(first, path.fields, slot === 0 ? null : slot - 1, path.access, carried, path.shape, depth);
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
    const kind = syntax.kind(signature);
    const constructing = kind.same(formConstructor);
    const annotation = constructing ? signature : kind.same(formArrow) ? syntax.arrowResult(signature) : syntax.result(signature);
    if (annotation === null) throw new Error("Missing declared result");
    const access = constructing ? valueMode : positions.access(syntax, bindings, annotation);
    const term = constructing ? null : written(syntax, positions, annotation);
    const form = types.kind(result);
    if (access.value() && !constructing && !form.same(kindCallable) && !form.same(kindUnion) && !form.same(kindVariable)
        && !form.same(kindApplication) && !form.same(kindInterface) && !form.same(kindNominal) && !form.same(kindFixedArray)) {
        return term === null ? types.ownedBinding() : invalid(syntax, annotation, reports);
    }
    const paths = loanPaths(syntax, bindings, annotation, constructing ? owner : null, types.layouts, null, reports);
    if (paths === null) return null;
    if (rowCount(paths) === 0) return term === null ? types.ownedBinding() : invalid(syntax, annotation, reports);
    let transferable = new PairIndex();
    const count = parameters.types().count();
    if (!reports.admitWork(chargeHeaders.work, count, syntax.span(annotation))) return null;
    if (receiver !== null && receiver.owned() && owner !== null) {
        const fields = loanPaths(syntax, bindings, signature, owner, types.layouts, null, reports);
        if (fields === null) return null;
        if (rowCount(fields) !== 0) transferable.insert(0, 0, 0);
    }
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        if (parameters.access(slot).owned()
            && possible(syntax, bindings, types, parameters.types().at(slot), syntax.parameter(signature, slot), reports)) {
            transferable.insert(slot + 1, 0, 0);
        }
        if (reports.stopped()) return null;
    }
    let maps = new OriginMaps();
    let origins = new ResultBinding(access);
    for (let index: uint32 = 0; index < rowCount(paths); index += 1) {
        const path = rowAt(paths, index);
        const source = constructing ? syntax.fieldType(bindings.definition(path.fields.at(0))) : annotation;
        let selected = constructing ? written(syntax, positions, source) : term;
        const start: uint32 = constructing ? 1 : 0;
        for (let step: uint32 = start; step < path.fields.count() && selected !== null; step += 1) {
            if (!syntax.kind(selected).same(formOriginMap)) break;
            selected = maps.select(syntax, bindings, selected, path.fields.at(step), reports);
            if (reports.stopped()) return null;
        }
        if (!choose(syntax, bindings, types, owner, signature, source, path, selected, receiver, parameters, transferable, origins, reports)) return null;
    }
    if (!maps.complete(syntax, reports)) return null;
    return types.internBinding(move(origins));
}

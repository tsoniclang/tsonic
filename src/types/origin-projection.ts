import { IdList } from "../base/id-list.js";
import { chargeSubstitution } from "../diagnostics/dimensions.js";
import { type DeclarationList } from "../base/id-lists.js";
import { type DeclarationId, type TypeId, type DeclarationDomain } from "../base/ids.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { kindAbsence, kindApplication, kindBoolean, kindCallable, kindFixedArray, kindInterface,
    kindNever, kindNominal, kindString, kindUnion, kindVariable, kindVoid } from "../model/type-kinds.js";
import { move, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import { editLast } from "../base/stack.js";
import type { Types } from "./formation.js";
import { commonOrigin, valueMode, ResultBinding, type ResultBindingId, type OriginExtent, type ResultMode } from "./origins.js";
import { type ParameterList } from "./type-rows.js";

// The signature pass records declaration paths, never trial-local type IDs.
// A slot is a class parameter whose eventual type supplies the suffix.
export class LoanPath {
    readonly fields: DeclarationList;
    access: ResultMode;
    shape: OriginExtent;
    readonly slot: uint32 | null;

    constructor(fields: owned<DeclarationList>, access: ResultMode, shape: OriginExtent, slot: uint32 | null) {
        this.fields = move(fields);
        this.slot = slot;
        this.shape = shape;
        this.access = access;
    }

    merge(this: mut<LoanPath>, fields: DeclarationList, access: ResultMode): boolean {
        if (this.fields.count() !== fields.count()) return false;
        for (let i: uint32 = 0; i < fields.count(); i += 1) {
            if (this.fields.at(i).position !== fields.at(i).position) return false;
        }
        if (access.mutable() || (access.read() && this.access.value())) {
            this.access = access;
            this.shape = commonOrigin;
        }
        return true;
    }
}

export class OriginLayouts {
    private emptyClasses: PairIndex;
    private parents: PairIndex;
    private classes: PairIndex;
    private paths: List<List<LoanPath>>;
    private prefixes: PairIndex;
    private targets: PairIndex;

    constructor() {
        this.emptyClasses = new PairIndex();
        this.parents = new PairIndex();
        this.classes = new PairIndex();
        this.paths = createList<List<LoanPath>>();
        this.prefixes = new PairIndex();
        this.targets = new PairIndex();
    }

    empty(owner: DeclarationId): boolean { return this.emptyClasses.lookup(owner.position, 0) !== null; }

    markEmpty(this: mut<OriginLayouts>, owner: DeclarationId): void {
        this.emptyClasses.insert(owner.position, 0, 0);
    }

    field(this: mut<OriginLayouts>, field: DeclarationId, owner: DeclarationId): void {
        this.parents.insert(field.position, 0, owner.position);
    }

    belongs(field: DeclarationId, owner: DeclarationId): boolean {
        const parent = this.parents.lookup(field.position, 0);
        return parent !== null && parent === owner.position;
    }

    record(this: mut<OriginLayouts>, owner: DeclarationId, paths: owned<List<LoanPath>>): void {
        for (let i: uint32 = 0; i < rowCount(paths); i += 1) {
            const path = rowAt(paths, i);
            const slot = path.slot;
            if (slot === null) continue;
            let prefix: uint32 = 0;
            for (let depth: uint32 = 0; depth < path.fields.count(); depth += 1) {
                const next = this.prefixes.count() + 1;
                prefix = this.prefixes.insert(prefix, path.fields.at(depth).position, next) ?? next;
            }
            this.targets.insert(owner.position, prefix, slot);
        }
        this.classes.insert(owner.position, 0, rowCount(this.paths));
        appendRow(this.paths, move(paths));
    }

    // A missing projection is not evidence of an empty path.
    project(types: Types, root: TypeId, binding: ResultBinding, row: uint32): TypeId | null {
        let type = root;
        let prefix: uint32 = 0;
        for (let depth: uint32 = 0; depth < binding.at(row).fieldCount(); depth += 1) {
            if (!types.kind(type).same(kindNominal)) return null;
            const next = this.prefixes.lookup(prefix, binding.field(row, depth).position);
            if (next === null) return null;
            prefix = next;
            const slot = this.targets.lookup(types.nominalOwner(type).position, prefix);
            if (slot === null) continue;
            if (slot >= types.argumentCount(type)) return null;
            type = types.argument(type, slot);
            prefix = 0;
        }
        return prefix === 0 ? type : null;
    }

    // Expand one closed substitution in field order. Across an array or a
    // union the path is opaque, just as in the syntax walk. A missing class
    // layout or an unresolved family leaves the original term intact.
    expand(types: Types, root: TypeId, reports: mut<Reports>, site: Span): List<LoanPath> | null {
        if (types.open(root)) return null;
        let result = createList<LoanPath>();
        let pending = createList<Projection>();
        appendRow(pending, new Projection(root, null, 0, false));
        let fields = new IdList<DeclarationDomain>();
        while (rowCount(pending) !== 0) {
            const step = popRow(pending);
            fields.truncate(step.depth);
            let type = step.type;
            const row = step.row;
            let access = valueMode;
            let shape = commonOrigin;
            let leaf = false;
            if (row !== null) {
                const table = this.classes.lookup(types.nominalOwner(type).position, 0);
                if (table === null) return null;
                const path = rowAt(rowAt(this.paths, table), row);
                if (!step.opaque) {
                    if (!reports.admitWork(chargeSubstitution, path.fields.count(), site)) return null;
                    for (let i: uint32 = 0; i < path.fields.count(); i += 1) fields.append(path.fields.at(i));
                }
                const slot = path.slot;
                if (slot !== null) type = types.argument(type, slot);
                else {
                    if (path.shape.subtree()) return null;
                    access = path.access;
                    if (!step.opaque) shape = path.shape;
                    leaf = true;
                }
            }
            if (!leaf) {
                const kind = types.kind(type);
                if (kind.numeric() || kind.same(kindAbsence) || kind.same(kindBoolean) || kind.same(kindString)
                    || kind.same(kindVoid) || kind.same(kindNever)) continue;
                // The written walk follows FixedArray elements. Fin and
                // resource handles carry no paths from their type arguments.
                if (kind.library() && !kind.same(kindFixedArray)) continue;
                if (kind.same(kindFixedArray)) {
                    if (!reports.admitWork(chargeSubstitution, 1, site)) return null;
                    appendRow(pending, new Projection(types.argument(type, 0), null, fields.count(), true));
                    continue;
                }
                if (kind.same(kindUnion) || kind.same(kindNominal)) {
                    let count: uint32 = 0;
                    if (kind.same(kindUnion)) count = types.alternativeCount(type);
                    else {
                        const owner = types.nominalOwner(type);
                        if (this.empty(owner)) continue;
                        const table = this.classes.lookup(owner.position, 0);
                        if (table === null) return null;
                        count = rowCount(rowAt(this.paths, table));
                    }
                    if (!reports.admitWork(chargeSubstitution, count, site)) return null;
                    for (let i = count; i > 0; i -= 1) {
                        const next = kind.same(kindUnion)
                            ? new Projection(types.alternative(type, i - 1), null, fields.count(), true)
                            : new Projection(type, i - 1, fields.count(), step.opaque);
                        appendRow(pending, next);
                    }
                    continue;
                }
                if (!kind.same(kindCallable) && !kind.same(kindInterface)) return null;
            }
            if (!reports.admitWork(chargeSubstitution, fields.count(), site)) return null;
            if (step.opaque && rowCount(result) !== 0 && editLast(result).merge(fields, access)) continue;
            let copy = new IdList<DeclarationDomain>();
            for (let i: uint32 = 0; i < fields.count(); i += 1) copy.append(fields.at(i));
            appendRow(result, new LoanPath(move(copy), access, shape, null));
        }
        return move(result);
    }
}

class Projection implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly row: uint32 | null;
    readonly depth: uint32;
    readonly opaque: boolean;

    constructor(type: TypeId, row: uint32 | null, depth: uint32, opaque: boolean) {
        this.type = type;
        this.row = row;
        this.depth = depth;
        this.opaque = opaque;
    }
}

export function inputDepth(types: Types, receiver: DeclarationId | null, fields: DeclarationList, shape: OriginExtent,
    input: TypeId | null): uint32 | null {
    let owner = receiver;
    if (input !== null) {
        const kind = types.kind(input);
        if (!kind.same(kindNominal)) {
            return shape.subtree() && (kind.same(kindVariable) || kind.same(kindApplication)) ? 0 : null;
        }
        owner = types.nominalOwner(input);
    }
    if (owner === null) return null;
    const length = fields.count();
    for (let index: uint32 = 0; index < length; index += 1) {
        if (types.layouts.belongs(fields.at(index), owner)) return length - index;
    }
    return null;
}

// Each path owns an ordered provider set. Expand the path first, then
// repeat the whole set for each resulting leaf, including its input depth.
function specialize(types: Types, parameters: ParameterList, result: TypeId, binding: ResultBinding,
    reports: mut<Reports>, site: Span): ResultBinding | null {
    let retained = new ResultBinding(binding.access);
    let fields = new IdList<DeclarationDomain>();
    let start: uint32 = 0;
    let changed = false;
    if (!reports.admitWork(chargeSubstitution, binding.count(), site)) return null;
    while (start < binding.count()) {
        const origin = binding.at(start);
        const width = origin.fieldCount();
        let end = start + 1;
        while (end < binding.count() && binding.at(end).offset === origin.offset && binding.at(end).fieldCount() === width) end += 1;
        if (!reports.admitWork(chargeSubstitution, width, site)) return null;
        fields.clear();
        for (let i: uint32 = 0; i < width; i += 1) fields.append(binding.field(start, i));
        const actual = origin.access.value() && origin.shape.subtree() ? types.layouts.project(types, result, binding, start) : null;
        const paths = actual === null ? null : types.layouts.expand(types, actual, reports, site);
        if (reports.stopped()) return null;
        if (paths !== null) changed = true;
        const count: uint32 = paths === null ? 1 : rowCount(paths);
        for (let index: uint32 = 0; index < count; index += 1) {
            fields.truncate(width);
            let access = origin.access;
            let shape = origin.shape;
            if (paths !== null) {
                const path = rowAt(paths, index);
                access = path.access;
                shape = path.shape;
                if (!reports.admitWork(chargeSubstitution, path.fields.count() + end - start, site)) return null;
                for (let i: uint32 = 0; i < path.fields.count(); i += 1) fields.append(path.fields.at(i));
            }
            const first = retained.count();
            for (let row = start; row < end; row += 1) {
                const source = binding.at(row);
                const parameter = source.parameter;
                let depth = source.inputDepth;
                if (paths !== null && source.carried && parameter !== null) {
                    if (!reports.admitWork(chargeSubstitution, fields.count(), site)) return null;
                    depth = inputDepth(types, null, fields, shape, parameters.types().at(parameter));
                }
                if (!reports.admitWork(chargeSubstitution, fields.count(), site)) return null;
                retained.append(first, fields, parameter, access, source.carried, shape, depth);
            }
        }
        start = end;
    }
    if (!changed) return null;
    return move(retained);
}

export function projectedBinding(types: mut<Types>, signature: TypeId, parameters: ParameterList, result: TypeId,
    reports: mut<Reports>, site: Span): ResultBindingId | null {
    const id = types.resultBindingId(signature);
    if (id.index() === 0 || types.resultType(signature).position === result.position || !types.binding(id).access.value()) return id;
    const projected = specialize(types, parameters, result, types.binding(id), reports, site);
    if (reports.stopped()) return null;
    return projected === null ? id : types.internBinding(move(projected));
}

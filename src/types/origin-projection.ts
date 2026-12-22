import { type TypeId, type ParameterList } from "./type-rows.js";
import { type DeclarationList, type DeclarationId, type Declaration } from "../names/declaration.js";
import { IdList } from "../base/id-list.js";
import { chargeSubstitution } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { kindAbsence, kindApplication, kindBoolean, kindCallable, kindFixedArray, kindInterface, kindNever,
    kindNominal, kindString, kindUnion, kindVariable, kindVoid } from "./domains.js";
import { move, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../base/stack.js";
import type { Types } from "./formation.js";
import { LoanPath, Provider, type OriginLayouts, commonOrigin, valueMode, ResultBinding, type ResultBindingId,
    type OriginExtent } from "./origins.js";

// A missing projection is not evidence of an empty path.
function project(types: Types, root: TypeId, binding: ResultBinding, row: uint32): TypeId | null {
    let type = root;
    let prefix: uint32 = 0;
    for (let depth: uint32 = 0; depth < binding.at(row).fieldCount(); depth += 1) {
        if (!types.kind(type).same(kindNominal)) return null;
        const next = types.layouts.prefix(prefix, binding.field(row, depth));
        if (next === null) return null;
        prefix = next;
        const slot = types.layouts.target(types.nominalOwner(type), prefix);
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
export function expandOrigins(layouts: OriginLayouts, types: Types, root: TypeId, reports: mut<Reports>, site: Span): List<LoanPath> | null {
    // During the template proof only explicit paths contribute. Substitution waits for a closed root.
    let result = createList<LoanPath>();
    let pending = createList<Projection>();
    appendRow(pending, new Projection(root, null, 0, false));
    let fields = new IdList<Declaration>();
    while (rowCount(pending) !== 0) {
        const step = popRow(pending);
        fields.truncate(step.depth);
        let type = step.type;
        const row = step.row;
        let access = valueMode;
        let shape = commonOrigin;
        let leaf = false;
        if (row !== null) {
            const path = layouts.path(types.nominalOwner(type), row);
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
            if (kind.same(kindVariable) || kind.same(kindApplication)) continue;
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
                const count = widthOf(layouts, types, type);
                if (count === null) return null;
                if (!reports.admitWork(chargeSubstitution, count, site)) return null;
                const container = new Projection(type, null, fields.count(), step.opaque);
                container.schedule(types, count, pending);
                continue;
            }
            if (!kind.same(kindCallable) && !kind.same(kindInterface)) return null;
        }
        if (!reports.admitWork(chargeSubstitution, fields.count(), site)) return null;
        if (step.opaque && rowCount(result) !== 0 && editLast(result).merge(fields, access)) continue;
        let copy = new IdList<Declaration>();
        for (let i: uint32 = 0; i < fields.count(); i += 1) copy.append(fields.at(i));
        appendRow(result, new LoanPath(move(copy), access, shape, null));
    }
    return move(result);
}

function widthOf(layouts: OriginLayouts, types: Types, type: TypeId): uint32 | null {
    if (types.kind(type).same(kindUnion)) return types.alternativeCount(type);
    const owner = types.nominalOwner(type);
    return layouts.empty(owner) ? 0 : layouts.pathCount(owner);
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

    schedule(types: Types, count: uint32, pending: mut<List<Projection>>): void {
        const union = types.kind(this.type).same(kindUnion);
        for (let i = count; i > 0; i -= 1) {
            const next = union
                ? new Projection(types.alternative(this.type, i - 1), null, this.depth, true)
                : new Projection(this.type, i - 1, this.depth, this.opaque);
            appendRow(pending, next);
        }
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
function specialize(types: Types, parameters: ParameterList, output: ResultProjection,
    reports: mut<Reports>, site: Span): ResultBinding | null {
    const binding = types.resultBinding(output.signature);
    const result = output.result;
    let retained = new ResultBinding(binding.access);
    let fields = new IdList<Declaration>();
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
        const actual = origin.access.value() && origin.shape.subtree() ? project(types, result, binding, start) : null;
        const paths = actual === null || types.open(actual) ? null : expandOrigins(types.layouts, types, actual, reports, site);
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
                retained.append(first, fields, new Provider(parameter, source.carried, depth), access, shape);
            }
        }
        start = end;
    }
    if (!changed) return null;
    return move(retained);
}

export class ResultProjection implements ImplicitlyCopyable {
    readonly signature: TypeId;
    readonly result: TypeId;

    constructor(signature: TypeId, result: TypeId) {
        this.signature = signature;
        this.result = result;
    }
}

export function projectedBinding(types: mut<Types>, output: ResultProjection, parameters: ParameterList,
    reports: mut<Reports>, site: Span): ResultBindingId | null {
    const id = types.resultBindingId(output.signature);
    if (id.same(types.ownedBinding()) || types.resultType(output.signature).same(output.result) || !types.binding(id).access.value()) return id;
    const projected = specialize(types, parameters, output, reports, site);
    if (reports.stopped()) return null;
    return projected === null ? id : types.internBinding(move(projected));
}

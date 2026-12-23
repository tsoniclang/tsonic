import { Id } from "../base/id.js";
import { type TypeId, type TypeRow, type ParameterList } from "./type-rows.js";
import { type DeclarationList, type DeclarationId, type Declaration } from "../names/declaration.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { chargeSubstitution } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { type Kind, kindAbsence, kindApplication, kindBoolean, kindCallable, kindInterface, kindNever, kindNominal, kindRecord,
    kindString, kindUnion, kindVariable, kindVoid, insideAt, kindEntry } from "./domains.js";
import { move, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../base/stack.js";
import type { Types } from "./formation.js";
import { LoanPath, Provider, type OriginLayouts, commonOrigin, valueMode, ResultBinding, type ResultBindingId,
    type OriginExtent } from "./origins.js";

// A missing projection is not evidence of an empty path.
function project(types: Types, root: TypeId, fields: DeclarationList): TypeId | null {
    let type = root;
    let prefix: uint32 = 0;
    for (let depth: uint32 = 0; depth < fields.count(); depth += 1) {
        if (!types.kind(type).same(kindNominal)) return null;
        const field = fields.at(depth);
        const component = prefix === 0 ? types.layouts.components.lookup(type.position, field.position) : null;
        if (component !== null) {
            type = new Id<TypeRow>(component);
            continue;
        }
        const next = types.layouts.prefix(prefix, field);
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

function suffix(types: Types, type: TypeId, path: LoanPath): TypeId | null {
    if (path.slot !== null) return types.argument(type, path.slot);
    const actual = project(types, type, path.fields);
    return actual !== null && actual.same(type) ? null : actual;
}

// Expand one closed substitution in field order. Across an array, a
// union or a record the path is opaque, just as in the syntax walk. A missing class
// layout or an unresolved family leaves the original term intact.
// All loans of an opaque part share one path, so each type is expanded once there.
export function expandOrigins(layouts: OriginLayouts, types: Types, root: TypeId, reports: mut<Reports>, site: Span): List<LoanPath> | null {
    let result = createList<LoanPath>();
    let pending = createList<Projection>();
    let seen = new PairIndex();
    let parts: uint32 = 0;
    appendRow(pending, new Projection(root, null, 0, 0));
    let fields = new IdList<Declaration>();
    while (rowCount(pending) !== 0) {
        const step = popRow(pending);
        fields.truncate(step.depth);
        let type = step.type;
        const row = step.row;
        let access = valueMode;
        let shape = commonOrigin;
        let leaf = false;
        parts += 1;
        if (row !== null) {
            const path = layouts.path(types.nominalOwner(type), row);
            if (!reports.admitWork(chargeSubstitution, path.fields.count(), site)) return null;
            if (step.opaque === 0) {
                for (let i: uint32 = 0; i < path.fields.count(); i += 1) fields.append(path.fields.at(i));
            }
            if (path.shape.subtree()) {
                const actual = suffix(types, type, path);
                if (actual === null) return null;
                type = actual;
            } else {
                access = path.access;
                if (step.opaque === 0) shape = path.shape;
                leaf = true;
            }
        }
        if (!leaf) {
            if (step.opaque !== 0 && seen.insert(step.opaque, type.position, 0) !== null) continue;
            const kind = types.kind(type);
            if (bare(kind)) continue;
            const at = insideAt(kind);
            const part = step.opaque === 0 ? parts : step.opaque;
            if (at !== null) {
                appendRow(pending, new Projection(types.argument(type, at), null, fields.count(), part));
                if (!reports.admitWork(chargeSubstitution, 1, site)) return null;
                continue;
            }
            if (kind.same(kindNominal) || together(kind)) {
                const count = widthOf(layouts, types, type);
                if (count === null) return null;
                if (!reports.admitWork(chargeSubstitution, count, site)) return null;
                new Projection(type, null, fields.count(), together(kind) ? part : step.opaque).schedule(types, count, pending);
                continue;
            }
            if (!kind.same(kindCallable) && !kind.same(kindInterface)) return null;
        }
        if (!reports.admitWork(chargeSubstitution, fields.count(), site)) return null;
        if (step.opaque !== 0 && rowCount(result) !== 0 && editLast(result).merge(fields, access)) continue;
        let copy = new IdList<Declaration>();
        for (let i: uint32 = 0; i < fields.count(); i += 1) copy.append(fields.at(i));
        appendRow(result, new LoanPath(move(copy), access, shape, null));
    }
    return move(result);
}

// No loan is in a value of this kind, or none is known yet.
function bare(kind: Kind): boolean {
    if (kind.library()) return insideAt(kind) === null;
    return kind.numeric() || kind.same(kindAbsence) || kind.same(kindBoolean) || kind.same(kindString) || kind.same(kindVoid)
        || kind.same(kindNever) || kind.same(kindEntry) || kind.same(kindVariable) || kind.same(kindApplication);
}

// Its parts have no path of their own.
function together(kind: Kind): boolean { return kind.same(kindUnion) || kind.same(kindRecord); }

function widthOf(layouts: OriginLayouts, types: Types, type: TypeId): uint32 | null {
    if (types.kind(type).same(kindUnion)) return types.alternativeCount(type);
    if (types.kind(type).same(kindRecord)) return types.argumentCount(type);
    const owner = types.nominalOwner(type);
    return layouts.empty(owner) ? 0 : layouts.pathCount(owner);
}

class Projection implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly row: uint32 | null;
    readonly depth: uint32;
    // The number of the opaque part below an array, a union or a record, or zero.
    readonly opaque: uint32;

    constructor(type: TypeId, row: uint32 | null, depth: uint32, opaque: uint32) {
        this.type = type;
        this.row = row;
        this.depth = depth;
        this.opaque = opaque;
    }

    schedule(types: Types, count: uint32, pending: mut<List<Projection>>): void {
        const kind = types.kind(this.type);
        for (let i = count; i > 0; i -= 1) {
            const part = kind.same(kindUnion) ? types.alternative(this.type, i - 1)
                : kind.same(kindRecord) ? types.argument(this.type, i - 1) : null;
            appendRow(pending, new Projection(part ?? this.type, part === null ? i - 1 : null, this.depth, this.opaque));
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

// Whether a loan of an input, at this path, can be the one that the row means.
export function selectsLoan(path: LoanPath, binding: ResultBinding, row: uint32): boolean {
    const item = binding.at(row);
    const depth = item.inputDepth;
    if (depth === null) return true;
    const start = item.fieldCount() - depth;
    for (let i: uint32 = 0; i < depth && i < path.fields.count(); i += 1) {
        if (!path.fields.at(i).same(binding.field(row, start + i))) return false;
    }
    return true;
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
        const actual = origin.access.value() && (origin.shape.subtree() || origin.shape.common()) ? project(types, result, fields) : null;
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
    if (!types.binding(id).needsProjection()) return id;
    const projected = specialize(types, parameters, output, reports, site);
    if (reports.stopped()) return null;
    return projected === null ? id : types.internBinding(move(projected));
}

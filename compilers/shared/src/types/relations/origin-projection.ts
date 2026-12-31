import { Id } from "../../base/identity/id.js";
import {
    declaredField,
    type LoanStep,
    namedStep,
    type RecordNames,
    recordPosition,
    type StepId,
    type StepList,
} from "../domains/steps.js";
import { type TypeId, type TypeRow, ParameterList } from "../rows/type-rows.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { chargeSubstitution } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import {
    kindChar,
    kindAbsence,
    kindBoolean,
    kindCallable,
    kindInterface,
    kindNever,
    kindNominal,
    kindRecord,
    kindString,
    kindUnion,
    kindVoid,
    insideAt,
} from "../domains/domains.js";
import { type borrow, move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { editLast } from "../../base/order/stack.js";
import type { Types } from "../formation/formation.js";
import {
    LoanPath,
    Provider,
    type OriginLayouts,
    leafOrigin,
    commonOrigin,
    subtreeOrigin,
    valueMode,
    ResultBinding,
    type ResultBindingId,
    type OriginExtent,
} from "../rows/origins.js";

// Goes from a type along the steps of a path. Between a class and the end of a path of its layout the type is not known.
class Descent {
    private type: TypeId;
    private prefix: uint32;

    constructor(type: TypeId) {
        this.type = type;
        this.prefix = 0;
    }

    // The type at this place, if it is known.
    at(): TypeId | null {
        return this.prefix === 0 ? this.type : null;
    }

    // False if the type has no such step. That is not evidence of an empty path.
    step(this: mut<Descent>, types: Types, next: StepId): boolean {
        const kind = types.kind(this.type);
        if (this.prefix === 0 && kind.same(kindRecord)) {
            const position = recordPosition(next, types.recordNames(this.type));
            if (position === null) {
                return false;
            }
            this.type = types.argument(this.type, position);
            return true;
        }
        if (!kind.same(kindNominal)) {
            return false;
        }
        const field = declaredField(next);
        const component =
            this.prefix === 0 && field !== null
                ? types.layouts.components.lookup(this.type.position, field.position)
                : null;
        if (component !== null) {
            this.type = new Id<TypeRow>(component);
            return true;
        }
        const prefix = types.layouts.prefix(this.prefix, next);
        if (prefix === null) {
            return false;
        }
        this.prefix = prefix;
        const slot = types.layouts.target(types.nominalOwner(this.type), prefix);
        if (slot === null) {
            return true;
        }
        if (slot >= types.argumentCount(this.type)) {
            return false;
        }
        this.type = types.argument(this.type, slot);
        this.prefix = 0;
        return true;
    }
}

function project(types: Types, root: TypeId, fields: StepList): TypeId | null {
    let descent = new Descent(root);
    for (let depth: uint32 = 0; depth < fields.count(); depth += 1) {
        if (!descent.step(types, fields.at(depth))) {
            return null;
        }
    }
    return descent.at();
}

function suffix(types: Types, type: TypeId, path: LoanPath): TypeId | null {
    if (path.slot !== null) {
        return types.argument(type, path.slot);
    }
    const actual = project(types, type, path.fields);
    return actual !== null && actual.same(type) ? null : actual;
}

// Expand one closed substitution in field order. Across an array or
// a union the path is opaque, just as in the syntax walk. A missing class
// layout or an unresolved family leaves the original term intact.
// All loans of an opaque part share one path, so each type is expanded once there.
// With `open`, a type parameter counts as something that can hold a loan. Without it nothing is known about its loans.
export function expandOrigins(
    types: Types,
    root: TypeId,
    open: boolean,
    reports: mut<Reports>,
    site: Span,
): List<LoanPath> | null {
    let result = createList<LoanPath>();
    let pending = createList<Projection>();
    let seen = new PairIndex();
    let parts: uint32 = 0;
    appendRow(pending, new Projection(root, null, 0, 0, null));
    let fields = new IdList<LoanStep>();
    while (rowCount(pending) !== 0) {
        const step = popRow(pending);
        fields.truncate(step.depth);
        if (step.next !== null) {
            fields.append(step.next);
        }
        let type = step.type;
        const row = step.row;
        let access = valueMode;
        let shape = commonOrigin;
        let leaf = false;
        let opaque = step.opaque;
        parts += 1;
        if (row !== null && types.kind(type).same(kindRecord)) {
            access = types.fieldAccess(type, row).local();
            if (step.opaque === 0) {
                shape = leafOrigin;
            }
            leaf = true;
        } else if (row !== null) {
            const path = types.layouts.path(types.nominalOwner(type), row);
            if (!reports.admitWork(chargeSubstitution, path.fields.count(), site)) {
                return null;
            }
            for (let i: uint32 = 0; step.opaque === 0 && i < path.fields.count(); i += 1) {
                fields.append(path.fields.at(i));
            }
            // Until its field type is known the layout shares one position for the contents of a written union.
            // The formed field itself decides whether there is still a container.
            const field = path.opaque ? project(types, type, path.fields) : null;
            if (field !== null && !field.same(type)) {
                type = field;
            } else if (path.shape.subtree()) {
                const actual = suffix(types, type, path);
                if (actual === null) {
                    return null;
                }
                type = actual;
                if (path.opaque && opaque === 0) {
                    opaque = parts;
                }
            } else {
                access = path.access;
                if (step.opaque === 0) {
                    shape = path.shape;
                }
                leaf = true;
            }
        }
        if (!leaf) {
            if (opaque !== 0 && seen.insert(opaque, type.position, 0) !== null) {
                continue;
            }
            const kind = types.kind(type);
            if (bare(types, type, open)) {
                continue;
            }
            const shared = insideAt(kind) !== null || kind.same(kindUnion);
            if (shared || kind.same(kindNominal) || kind.same(kindRecord)) {
                const parent = new Projection(
                    type,
                    null,
                    fields.count(),
                    shared && opaque === 0 ? parts : opaque,
                    null,
                );
                if (!parent.schedule(types, open, pending, reports, site)) {
                    return null;
                }
                continue;
            }
            if (kind.open()) {
                shape = subtreeOrigin;
            } else if (!kind.same(kindCallable) && !kind.same(kindInterface)) {
                return null;
            }
        }
        if (!reports.admitWork(chargeSubstitution, fields.count(), site)) {
            return null;
        }
        if (opaque !== 0 && rowCount(result) !== 0 && editLast(result).merge(fields, access, shape)) {
            continue;
        }
        appendRow(result, new LoanPath(copied(fields), access, shape, null, false));
    }
    return move(result);
}

function copied(fields: StepList): StepList {
    let result = new IdList<LoanStep>();
    for (let i: uint32 = 0; i < fields.count(); i += 1) {
        result.append(fields.at(i));
    }
    return move(result);
}

// No loan is in a value of this type, or none is known yet.
function bare(types: Types, type: TypeId, open: boolean): boolean {
    const kind = types.storageKind(type);
    if (kind.library()) {
        return insideAt(kind) === null;
    }
    if (kind.open()) {
        return !open || !types.arbitrary(type);
    }
    return (
        kind.numeric() ||
        kind.same(kindAbsence) ||
        kind.same(kindBoolean) ||
        kind.same(kindChar) ||
        kind.same(kindString) ||
        kind.same(kindVoid) ||
        kind.same(kindNever)
    );
}

// Whether a loan can be in a value of this type. A record can name one type in many fields, and each type is asked once. Null if
// the work is refused.
function holdsLoan(types: Types, root: TypeId, open: boolean, reports: mut<Reports>, site: Span): boolean | null {
    let seen = new PairIndex();
    let pending = new IdList<TypeRow>();
    pending.append(root);
    while (pending.count() !== 0) {
        const type = pending.pop();
        if (seen.insert(type.position, 0, 0) !== null) {
            continue;
        }
        const kind = types.kind(type);
        if (bare(types, type, open)) {
            continue;
        }
        const at = insideAt(kind);
        if (at !== null) {
            pending.append(types.argument(type, at));
        } else if (kind.same(kindUnion) || kind.same(kindRecord)) {
            const count = types.partCount(type);
            if (!reports.admitWork(chargeSubstitution, count, site)) {
                return null;
            }
            for (let i: uint32 = 0; i < count; i += 1) {
                if (kind.same(kindRecord) && !types.fieldAccess(type, i).owned()) {
                    return true;
                }
                pending.append(types.part(type, i));
            }
        } else if (!kind.same(kindNominal) || !types.layouts.empty(types.nominalOwner(type))) {
            return true;
        }
    }
    return false;
}

// How many parts have to be looked at. Null if that is not known, or if the work is refused.
function widthOf(types: Types, type: TypeId, open: boolean, reports: mut<Reports>, site: Span): uint32 | null {
    if (types.kind(type).same(kindUnion)) {
        return types.alternativeCount(type);
    }
    if (types.kind(type).same(kindRecord)) {
        const holds = holdsLoan(types, type, open, reports, site);
        return holds === null ? null : holds ? types.argumentCount(type) : 0;
    }
    const layouts: borrow<OriginLayouts> = types.layouts;
    const owner = types.nominalOwner(type);
    return layouts.empty(owner) ? 0 : layouts.pathCount(owner);
}

class Projection implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly row: uint32 | null;
    readonly depth: uint32;
    // The number of the opaque part below an array or a union, or zero.
    readonly opaque: uint32;
    // The step that leads here from the path in front of it.
    readonly next: StepId | null;

    constructor(type: TypeId, row: uint32 | null, depth: uint32, opaque: uint32, next: StepId | null) {
        this.type = type;
        this.row = row;
        this.depth = depth;
        this.opaque = opaque;
        this.next = next;
    }

    // Charge for the children before putting them on the stack in reverse order.
    schedule(types: Types, open: boolean, pending: mut<List<Projection>>, reports: mut<Reports>, site: Span): boolean {
        const kind = types.kind(this.type);
        const at = insideAt(kind);
        if (at !== null) {
            if (!reports.admitWork(chargeSubstitution, 1, site)) {
                return false;
            }
            appendRow(pending, new Projection(types.argument(this.type, at), null, this.depth, this.opaque, null));
            return true;
        }
        const count = widthOf(types, this.type, open, reports, site);
        if (count === null || !reports.admitWork(chargeSubstitution, count, site)) {
            return false;
        }
        const record = kind.same(kindRecord);
        for (let i = count; i > 0; i -= 1) {
            const part = kind.same(kindUnion)
                ? types.alternative(this.type, i - 1)
                : record
                  ? types.argument(this.type, i - 1)
                  : null;
            const next = record && this.opaque === 0 ? namedStep(types.recordNames(this.type), i - 1) : null;
            if (record && !types.fieldAccess(this.type, i - 1).owned()) {
                appendRow(pending, new Projection(this.type, i - 1, this.depth, this.opaque, next));
            } else {
                appendRow(
                    pending,
                    new Projection(part ?? this.type, part === null ? i - 1 : null, this.depth, this.opaque, next),
                );
            }
        }
        return true;
    }
}

// Where the loan of a result can come from. The receiver is null for a value of the input.
export class InputPlace implements ImplicitlyCopyable {
    readonly receiver: DeclarationId | null;
    readonly input: TypeId | null;
    // Null if a constructor gives it.
    readonly result: TypeId | null;

    constructor(receiver: DeclarationId | null, input: TypeId | null, result: TypeId | null) {
        this.receiver = receiver;
        this.input = input;
        this.result = result;
    }
}

// How many steps at the end of the path are steps in the input. The input begins where the result has its type. If the type at the
// place is not known, its fields decide, and only if they name one place.
export function inputDepth(types: Types, place: InputPlace, fields: StepList, shape: OriginExtent): uint32 | null {
    const input = place.input;
    let owner = place.receiver;
    let names: RecordNames | null = null;
    if (input !== null) {
        const kind = types.kind(input);
        if (types.arbitrary(input)) {
            return shape.subtree() ? 0 : null;
        }
        if (kind.same(kindRecord)) {
            names = types.recordNames(input);
        } else if (kind.same(kindNominal)) {
            owner = types.nominalOwner(input);
        } else {
            return null;
        }
    }
    const result = place.result;
    let descent: Descent | null = result === null ? null : new Descent(result);
    const length = fields.count();
    let found: uint32 | null = null;
    for (let index: uint32 = 0; index < length; index += 1) {
        const next = fields.at(index);
        const field = declaredField(next);
        const begins =
            names !== null
                ? recordPosition(next, names) !== null
                : owner !== null && field !== null && types.layouts.belongs(field, owner);
        const actual = descent === null ? null : descent.at();
        if (begins && input === null) {
            return length - index;
        }
        if (begins && actual !== null && input !== null && actual.same(input)) {
            return length - index;
        }
        if (begins && actual === null) {
            if (found !== null) {
                return null;
            }
            found = length - index;
        }
        if (descent !== null && !descent.step(types, next)) {
            descent = null;
        }
    }
    return found;
}

// Whether a loan of an input, at this path, can be the one that the row means.
export function selectsLoan(path: LoanPath, binding: ResultBinding, row: uint32): boolean {
    const item = binding.at(row);
    const stored = item.stored;
    if (stored !== null) {
        return path.fields.count() !== 0 && path.fields.at(0).same(stored);
    }
    const depth = item.inputDepth;
    if (depth === null) {
        return true;
    }
    const start = item.fieldCount() - depth;
    for (let i: uint32 = 0; i < depth && i < path.fields.count(); i += 1) {
        if (!path.fields.at(i).same(binding.field(row, start + i))) {
            return false;
        }
    }
    return true;
}

// Each path owns an ordered provider set. Expand the path first, then
// repeat the whole set for each resulting leaf, including its input depth.
function specialize(
    types: Types,
    parameters: ParameterList,
    output: ResultProjection,
    reports: mut<Reports>,
    site: Span,
): ResultBinding | null {
    const binding = types.resultBinding(output.signature);
    const result = output.result;
    let retained = new ResultBinding(binding.access);
    let fields = new IdList<LoanStep>();
    let start: uint32 = 0;
    let changed = false;
    if (!reports.admitWork(chargeSubstitution, binding.count(), site)) {
        return null;
    }
    while (start < binding.count()) {
        const origin = binding.at(start);
        const width = origin.fieldCount();
        let end = start + 1;
        while (
            end < binding.count() &&
            binding.at(end).offset === origin.offset &&
            binding.at(end).fieldCount() === width
        ) {
            end += 1;
        }
        if (!reports.admitWork(chargeSubstitution, width, site)) {
            return null;
        }
        fields.clear();
        for (let i: uint32 = 0; i < width; i += 1) {
            fields.append(binding.field(start, i));
        }
        const actual = origin.shape.leaf() ? null : project(types, result, fields);
        const paths =
            actual === null || types.arbitrary(actual) ? null : expandOrigins(types, actual, true, reports, site);
        if (reports.stopped()) {
            return null;
        }
        if (paths !== null) {
            changed = true;
        }
        const count: uint32 = paths === null ? 1 : rowCount(paths);
        for (let index: uint32 = 0; index < count; index += 1) {
            fields.truncate(width);
            let access = origin.access;
            let shape = origin.shape;
            if (paths !== null) {
                const path = rowAt(paths, index);
                access = path.access;
                shape = path.shape;
                if (!reports.admitWork(chargeSubstitution, path.fields.count() + end - start, site)) {
                    return null;
                }
                for (let i: uint32 = 0; i < path.fields.count(); i += 1) {
                    fields.append(path.fields.at(i));
                }
            }
            const first = retained.count();
            for (let row = start; row < end; row += 1) {
                const source = binding.at(row);
                const parameter = source.parameter;
                let depth = source.inputDepth;
                if (paths !== null && source.carried && parameter !== null) {
                    if (!reports.admitWork(chargeSubstitution, fields.count(), site)) {
                        return null;
                    }
                    depth = inputDepth(
                        types,
                        new InputPlace(null, parameters.types().at(parameter), result),
                        fields,
                        shape,
                    );
                }
                if (!reports.admitWork(chargeSubstitution, fields.count(), site)) {
                    return null;
                }
                retained.append(
                    first,
                    fields,
                    new Provider(parameter, source.carried, depth, source.stored),
                    access,
                    shape,
                );
            }
        }
        start = end;
    }
    if (!changed) {
        return null;
    }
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

export function projectedBinding(
    types: mut<Types>,
    output: ResultProjection,
    parameters: ParameterList,
    reports: mut<Reports>,
    site: Span,
): ResultBindingId | null {
    const id = types.resultBindingId(output.signature);
    if (!types.binding(id).needsProjection()) {
        return id;
    }
    const projected = specialize(types, parameters, output, reports, site);
    if (reports.stopped()) {
        return null;
    }
    return projected === null ? id : types.internBinding(move(projected));
}

// Fields can have become concrete since the signature was formed, even without another substitution.
export function finishedSignature(
    types: mut<Types>,
    type: TypeId,
    result: TypeId,
    site: Span,
    reports: mut<Reports>,
): TypeId | null {
    if (result.same(types.resultType(type)) && !types.resultBinding(type).needsProjection()) {
        return type;
    }
    let inputs = new ParameterList();
    for (let i: uint32 = 0; i < types.parameterCount(type); i += 1) {
        const input = types.input(type, i);
        inputs.append(input.type, input.access);
    }
    const binding = projectedBinding(types, new ResultProjection(type, result), inputs, reports, site);
    return binding === null ? null : types.callable(inputs, result, binding);
}

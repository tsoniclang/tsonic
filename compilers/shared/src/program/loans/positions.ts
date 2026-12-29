import type { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { chargePublication, chargeSubstitution } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Error, is, move, type borrow, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { FieldHeader } from "../../signatures/types/publication.js";
import type { Span } from "../../source/span.js";
import {
    kindCallable,
    kindInterface,
    kindNominal,
    kindRecord,
    kindUnion,
    insideAt,
} from "../../types/domains/domains.js";
import { expandOrigins, selectsLoan } from "../../types/relations/origin-projection.js";
import { type LoanPath, Provider, ResultBinding, valueMode } from "../../types/rows/origins.js";
import { declaredField, recordPosition, type StepId } from "../../types/domains/steps.js";
import { PassingMode, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import type { Layouts } from "../types/layouts.js";
import { LoanPosition } from "../../verify/state/evidence.js";

// Signature paths use declarations. Body projections use the corresponding field numbers.
class Positions {
    private readonly paths: List<LoanPath>;
    private readonly descriptions: List<LoanPosition>;
    private readonly hidden: List<TypeId | null>;
    // The open types that can have the loan of each open position. None for any other position.
    private readonly parts: List<IdList<TypeRow>>;
    private readonly offsets: Uint32Vector;
    private readonly fields: Uint32Vector;
    private readonly steps: PairIndex;
    private readonly leaves: PairIndex;
    // The number of types that were visited for the open parts.
    readonly work: uint32;

    constructor(bindings: Bindings, headers: Headers, type: TypeId, paths: owned<List<LoanPath>>) {
        let parts = createList<IdList<TypeRow>>();
        let work: uint32 = 0;
        let hidden = createList<TypeId | null>();
        let descriptions = createList<LoanPosition>();
        let offsets = new Uint32Vector(0xffff_ffff);
        let fields = new Uint32Vector(0xffff_ffff);
        let steps = new PairIndex();
        let leaves = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(paths); i += 1) {
            const path = rowAt(paths, i);
            offsets.append(fields.count());
            let cleanup = false;
            let inner: TypeId | null = type;
            let prefix: uint32 = 0;
            for (let j: uint32 = 0; j < path.fields.count(); j += 1) {
                const step = path.fields.at(j);
                const next = steps.count() + 1;
                prefix = steps.insert(prefix, step.position, next) ?? next;
                const names = headers.types().stepNames(step);
                if (names !== null) {
                    if (inner === null) {
                        throw new Error("Invalid loan field path");
                    }
                    const number = recordPosition(step, names);
                    if (number === null) {
                        throw new Error("Missing field of a record with a loan");
                    }
                    fields.append(number);
                    inner = partType(headers, inner, step);
                    continue;
                }
                const field = declaredField(step);
                if (field === null) {
                    throw new Error("Unknown step of a loan");
                }
                const owner = bindings.parent(field);
                if (owner === null) {
                    throw new Error("Missing loan field owner");
                }
                if (headers.dropHook(owner) !== null) {
                    cleanup = true;
                }
                const member = headers.at(field);
                if (inner === null || !is<FieldHeader>(member)) {
                    throw new Error("Invalid loan field path");
                }
                inner = member.access.value() ? headers.component(inner, field) : null;
                fields.append(bindings.fieldPosition(owner, field));
            }
            leaves.insert(prefix, 0, i);
            appendRow(hidden, inner);
            const open = path.shape.subtree();
            let found = new IdList<TypeRow>();
            if (open && inner !== null) {
                work += openParts(headers, inner, found);
            }
            appendRow(parts, move(found));
            appendRow(descriptions, new LoanPosition(new PassingMode(path.access), cleanup, path.fields.count(), open));
        }
        this.hidden = move(hidden);
        this.parts = move(parts);
        this.work = work;
        this.paths = move(paths);
        this.descriptions = move(descriptions);
        this.offsets = move(offsets);
        this.fields = move(fields);
        this.steps = move(steps);
        this.leaves = move(leaves);
    }

    count(): uint32 {
        return rowCount(this.paths);
    }
    at(position: uint32, layouts: Layouts): LoanPosition {
        const row: LoanPosition = rowAt(this.descriptions, position);
        const hidden: TypeId | null = rowAt(this.hidden, position);
        if (hidden === null || !layouts.readsLoans(hidden)) {
            return row;
        }
        return new LoanPosition(row.access, true, row.depth, row.open);
    }

    open(position: uint32): boolean {
        return rowAt(this.descriptions, position).open;
    }

    // Whether the result has a loan at its open position with all type arguments with which this position has one.
    leads(position: uint32, result: Positions, target: uint32): boolean {
        const from = rowAt(this.parts, position);
        const to = rowAt(result.parts, target);
        for (let i: uint32 = 0; i < from.count(); i += 1) {
            let found = false;
            for (let j: uint32 = 0; j < to.count(); j += 1) {
                if (to.at(j).same(from.at(i))) {
                    found = true;
                }
            }
            if (!found) {
                return false;
            }
        }
        return this.open(position);
    }

    field(position: uint32, depth: uint32): uint32 {
        return this.fields.at(this.offsets.at(position) + depth);
    }

    // A made clone reads the same path of its input for every loan of the result.
    copyBinding(reports: mut<Reports>, site: Span): ResultBinding | null {
        let binding = new ResultBinding(valueMode);
        for (let i: uint32 = 0; i < rowCount(this.paths); i += 1) {
            const path = rowAt(this.paths, i);
            const depth = path.fields.count();
            if (!reports.admitWork(chargePublication, depth + 1, site)) {
                return null;
            }
            const source = new Provider(0, true, depth, null);
            binding.append(i, path.fields, source, path.access, path.shape);
        }
        return move(binding);
    }

    result(binding: ResultBinding, row: uint32): uint32 {
        let prefix: uint32 = 0;
        for (let i: uint32 = 0; i < binding.at(row).fieldCount(); i += 1) {
            const step = this.steps.lookup(prefix, binding.field(row, i).position);
            if (step === null) {
                throw new Error("Unknown loan path in result");
            }
            prefix = step;
        }
        const position = this.leaves.lookup(prefix, 0);
        if (position === null) {
            throw new Error("Result path does not end at a loan");
        }
        return position;
    }

    selects(position: uint32, binding: ResultBinding, row: uint32): boolean {
        return selectsLoan(rowAt(this.paths, position), binding, row);
    }
}

const without: uint32 = 0;
const withLoan: uint32 = 1;
const begun: uint32 = 2;

// How many parts of the type can hold a loan.
function partCount(headers: Headers, type: TypeId): uint32 {
    const types = headers.types();
    const kind = types.kind(type);
    if (kind.same(kindUnion)) {
        return types.alternativeCount(type);
    }
    if (kind.same(kindRecord)) {
        return types.argumentCount(type);
    }
    if (insideAt(kind) !== null) {
        return 1;
    }
    if (!kind.same(kindNominal)) {
        return 0;
    }
    const owner = types.nominalOwner(type);
    if (types.layouts.empty(owner)) {
        return 0;
    }
    const count = types.layouts.pathCount(owner);
    if (count === null) {
        throw new Error("Missing loan layout of a closed type");
    }
    return count;
}

// The type of the field behind this step, in a class or a record.
function partType(headers: Headers, type: TypeId, step: StepId): TypeId {
    const types = headers.types();
    const field = declaredField(step);
    if (field !== null) {
        const found = headers.component(type, field);
        if (found === null) {
            throw new Error("Missing type of a field with loans");
        }
        return found;
    }
    const position = types.kind(type).same(kindRecord) ? recordPosition(step, types.recordNames(type)) : null;
    if (position === null) {
        throw new Error("Not a field of this record");
    }
    return types.argument(type, position);
}

// The type of a part, or null if the part is a loan itself.
function partOf(headers: Headers, type: TypeId, position: uint32): TypeId | null {
    const types = headers.types();
    const kind = types.kind(type);
    if (kind.same(kindUnion)) {
        return types.alternative(type, position);
    }
    if (kind.same(kindRecord)) {
        return types.fieldAccess(type, position).owned() ? types.argument(type, position) : null;
    }
    const at = insideAt(kind);
    if (at !== null) {
        return types.argument(type, at);
    }
    const path = types.layouts.path(types.nominalOwner(type), position);
    if (!path.shape.subtree()) {
        return null;
    }
    const slot = path.slot;
    if (slot !== null) {
        return types.argument(type, slot);
    }
    let inner = type;
    for (let step: uint32 = 0; step < path.fields.count(); step += 1) {
        inner = partType(headers, inner, path.fields.at(step));
    }
    return inner;
}

// Adds the type parameters, and their applications, whose values are somewhere in a value of this type. Gives the number of
// visited types.
function openParts(headers: Headers, root: TypeId, result: mut<IdList<TypeRow>>): uint32 {
    let known = new PairIndex();
    let pending = new IdList<TypeRow>();
    pending.append(root);
    while (pending.count() !== 0) {
        const type = pending.pop();
        if (known.insert(type.position, 0, 0) !== null) {
            continue;
        }
        if (headers.types().arbitrary(type)) {
            result.append(type);
        }
        for (let position: uint32 = 0; position < partCount(headers, type); position += 1) {
            const part = partOf(headers, type, position);
            if (part !== null) {
                pending.append(part);
            }
        }
    }
    return known.count();
}

// Which types hold a loan. An open type can hold one. The parts of a type are answered before it. Types that contain each other
// are answered together, when the first of them that was begun is done.
class Holders {
    // The row of each type that was begun, in this order.
    private rows: PairIndex;
    private answers: Uint32Vector;
    // The first row that the type of a begun row is known to lead back to.
    private lows: Uint32Vector;
    // The rows without an answer.
    private open: Uint32Vector;

    constructor() {
        this.rows = new PairIndex();
        this.answers = new Uint32Vector(0xffff_ffff);
        this.lows = new Uint32Vector(0xffff_ffff);
        this.open = new Uint32Vector(0xffff_ffff);
    }

    // Null if the work is not admitted.
    holds(this: mut<Holders>, headers: Headers, root: TypeId, site: Span, reports: mut<Reports>): boolean | null {
        let pending = new IdList<TypeRow>();
        pending.append(root);
        while (pending.count() !== 0) {
            const type: Id<TypeRow> = pending.at(pending.count() - 1);
            const row = this.begin(type);
            if (this.answers.at(row) !== begun) {
                pending.pop();
                continue;
            }
            const count = partCount(headers, type);
            if (count !== 0 && !reports.admitWork(chargeSubstitution, count, site)) {
                return null;
            }
            const before = pending.count();
            const found = this.decide(headers, type, row, count, pending);
            // Parts that are not begun yet come first.
            if (!found && pending.count() !== before) {
                continue;
            }
            pending.truncate(before - 1);
            if (found) {
                this.answer(row, withLoan);
            } else if (this.lows.at(row) === row) {
                this.answer(row, without);
            }
        }
        const row = this.rows.lookup(root.position, 0);
        return row !== null && this.answers.at(row) === withLoan;
    }

    private begin(this: mut<Holders>, type: TypeId): uint32 {
        const next = this.rows.count();
        const known = this.rows.insert(type.position, 0, next);
        if (known !== null) {
            return known;
        }
        this.answers.append(begun);
        this.lows.append(next);
        this.open.append(next);
        return next;
    }

    // The open rows from this one on lead to it.
    private answer(this: mut<Holders>, row: uint32, answer: uint32): void {
        while (this.open.count() !== 0 && this.open.at(this.open.count() - 1) >= row) {
            const last = this.open.pop();
            this.answers.replace(last, answer);
        }
    }

    // Whether a part is known to hold a loan. Adds the parts that are not begun.
    private decide(
        this: mut<Holders>,
        headers: Headers,
        type: TypeId,
        row: uint32,
        count: uint32,
        pending: mut<IdList<TypeRow>>,
    ): boolean {
        const kind = headers.types().kind(type);
        if (kind.same(kindCallable) || kind.same(kindInterface) || headers.types().arbitrary(type)) {
            return true;
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            const part = partOf(headers, type, position);
            if (part === null) {
                return true;
            }
            const other = this.rows.lookup(part.position, 0);
            if (other === null) {
                pending.append(part);
                continue;
            }
            const answer = this.answers.at(other);
            if (answer === withLoan) {
                return true;
            }
            const low = this.lows.at(other);
            if (answer === begun && low < this.lows.at(row)) {
                this.lows.replace(row, low);
            }
        }
        return false;
    }
}

export class Loans {
    private holders: Holders;
    private lookup: PairIndex;
    private stored: List<Positions>;

    constructor() {
        this.holders = new Holders();
        this.lookup = new PairIndex();
        this.stored = createList<Positions>();
    }

    include(
        this: mut<Loans>,
        bindings: Bindings,
        headers: Headers,
        type: TypeId,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        if (this.lookup.lookup(type.position, 0) !== null) {
            return true;
        }
        const holds = this.holders.holds(headers, type, site, reports);
        if (holds === null) {
            return false;
        }
        if (!holds) {
            this.lookup.insert(type.position, 0, 0);
            return true;
        }
        const types = headers.types();
        const paths = expandOrigins(types, type, true, reports, site);
        if (paths === null) {
            if (reports.stopped()) {
                return false;
            }
            throw new Error("Missing loan paths of a type");
        }
        if (rowCount(paths) === 0) {
            throw new Error("Expected a loan in the type");
        }
        if (!reports.admitWork(chargePublication, rowCount(paths), site)) {
            return false;
        }
        const positions = new Positions(bindings, headers, type, move(paths));
        if (positions.work !== 0 && !reports.admitWork(chargeSubstitution, positions.work, site)) {
            return false;
        }
        this.lookup.insert(type.position, 0, rowCount(this.stored) + 1);
        appendRow(this.stored, move(positions));
        return true;
    }

    count(type: TypeId): uint32 {
        const row = this.lookup.lookup(type.position, 0);
        if (row === null) {
            throw new Error("The loans of this type have not been computed");
        }
        return row === 0 ? 0 : rowAt(this.stored, row - 1).count();
    }

    // Whether every loan of such a value is one of an open type.
    open(type: TypeId): boolean {
        const count = this.count(type);
        for (let position: uint32 = 0; position < count; position += 1) {
            if (!this.at(type).open(position)) {
                return false;
            }
        }
        return count !== 0;
    }

    at(type: TypeId): borrow<Positions, this> {
        const row = this.lookup.lookup(type.position, 0);
        if (row === null || row === 0) {
            throw new Error("Type has no loan positions");
        }
        return rowAt(this.stored, row - 1);
    }
}

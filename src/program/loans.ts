import type { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { chargePublication, chargeSubstitution } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Bindings } from "../names/scopes.js";
import { Error, is, move, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import { FieldHeader } from "../signatures/publication.js";
import type { Span } from "../source/span.js";
import { kindCallable, kindFixedArray, kindInterface, kindNominal, kindUnion } from "../types/domains.js";
import { expandOrigins } from "../types/origin-projection.js";
import type { LoanPath, ResultBinding } from "../types/origins.js";
import { PassingMode, type TypeId, type TypeRow } from "../types/type-rows.js";
import type { Layouts } from "./layouts.js";
import { LoanPosition } from "../verify/evidence.js";

// Signature paths use declarations. Body projections use the corresponding field numbers.
class Positions {
    private readonly paths: List<LoanPath>;
    private readonly descriptions: List<LoanPosition>;
    private readonly hidden: List<TypeId | null>;
    private readonly offsets: Uint32Vector;
    private readonly fields: Uint32Vector;
    private readonly steps: PairIndex;
    private readonly leaves: PairIndex;

    constructor(bindings: Bindings, headers: Headers, type: TypeId, paths: owned<List<LoanPath>>) {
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
                const field = path.fields.at(j);
                const owner = bindings.parent(field);
                if (owner === null) throw new Error("Missing loan field owner");
                if (headers.dropHook(owner) !== null) cleanup = true;
                const member = headers.at(field);
                if (inner === null || !is<FieldHeader>(member)) throw new Error("Invalid loan field path");
                inner = member.access.value() ? headers.component(inner, field) : null;
                fields.append(bindings.fieldPosition(owner, field));
                const next = steps.count() + 1;
                prefix = steps.insert(prefix, field.position, next) ?? next;
            }
            leaves.insert(prefix, 0, i);
            appendRow(hidden, inner);
            appendRow(descriptions, new LoanPosition(new PassingMode(path.access), cleanup, path.fields.count()));
        }
        this.hidden = move(hidden);
        this.paths = move(paths);
        this.descriptions = move(descriptions);
        this.offsets = move(offsets);
        this.fields = move(fields);
        this.steps = move(steps);
        this.leaves = move(leaves);
    }

    count(): uint32 { return rowCount(this.paths); }
    at(position: uint32, layouts: Layouts): LoanPosition {
        const row: LoanPosition = rowAt(this.descriptions, position);
        const hidden: TypeId | null = rowAt(this.hidden, position);
        if (hidden === null || !layouts.readsLoans(hidden)) return row;
        return new LoanPosition(row.access, true, row.depth);
    }

    field(position: uint32, depth: uint32): uint32 { return this.fields.at(this.offsets.at(position) + depth); }

    result(binding: ResultBinding, row: uint32): uint32 {
        let prefix: uint32 = 0;
        for (let i: uint32 = 0; i < binding.at(row).fieldCount(); i += 1) {
            const step = this.steps.lookup(prefix, binding.field(row, i).position);
            if (step === null) throw new Error("Unknown loan path in result");
            prefix = step;
        }
        const position = this.leaves.lookup(prefix, 0);
        if (position === null) throw new Error("Result path does not end at a loan");
        return position;
    }

    selects(position: uint32, binding: ResultBinding, row: uint32): boolean {
        const item = binding.at(row);
        const depth = item.inputDepth;
        if (depth === null) return true;
        const start = item.fieldCount() - depth;
        const path = rowAt(this.paths, position);
        for (let i: uint32 = 0; i < depth && i < path.fields.count(); i += 1) {
            if (!path.fields.at(i).same(binding.field(row, start + i))) return false;
        }
        return true;
    }
}

const without: uint32 = 0;
const withLoan: uint32 = 1;

// How many parts of the type can hold a loan.
function partCount(headers: Headers, type: TypeId): uint32 {
    const types = headers.types();
    const kind = types.kind(type);
    if (kind.same(kindUnion)) return types.alternativeCount(type);
    if (kind.same(kindFixedArray)) return 1;
    if (!kind.same(kindNominal)) return 0;
    const owner = types.nominalOwner(type);
    if (types.layouts.empty(owner)) return 0;
    const count = types.layouts.pathCount(owner);
    if (count === null) throw new Error("Missing loan layout of a closed type");
    return count;
}

// The type of a part, or null if the part is a loan itself.
function partOf(headers: Headers, type: TypeId, position: uint32): TypeId | null {
    const types = headers.types();
    const kind = types.kind(type);
    if (kind.same(kindUnion)) return types.alternative(type, position);
    if (kind.same(kindFixedArray)) return types.argument(type, 0);
    const path = types.layouts.path(types.nominalOwner(type), position);
    if (!path.shape.subtree()) return null;
    const slot = path.slot;
    if (slot !== null) return types.argument(type, slot);
    let inner = type;
    for (let step: uint32 = 0; step < path.fields.count(); step += 1) {
        const next = headers.component(inner, path.fields.at(step));
        if (next === null) throw new Error("Missing type of a field with loans");
        inner = next;
    }
    return inner;
}

// Which closed types hold a loan. The parts of a type are answered before it.
class Holders {
    private known: PairIndex;

    constructor() { this.known = new PairIndex(); }

    // Null if the work is not admitted.
    holds(this: mut<Holders>, headers: Headers, root: TypeId, site: Span, reports: mut<Reports>): boolean | null {
        let pending = new IdList<TypeRow>();
        pending.append(root);
        while (pending.count() !== 0) {
            const type: Id<TypeRow> = pending.at(pending.count() - 1);
            if (this.known.lookup(type.position, 0) !== null) {
                pending.pop();
                continue;
            }
            const count = partCount(headers, type);
            if (count !== 0 && !reports.admitWork(chargeSubstitution, count, site)) return null;
            const before = pending.count();
            const found = this.decide(headers, type, count, pending);
            // Parts that are not answered yet come first.
            if (!found && pending.count() !== before) continue;
            pending.truncate(before - 1);
            this.known.insert(type.position, 0, found ? withLoan : without);
        }
        const answer = this.known.lookup(root.position, 0);
        return answer !== null && answer === withLoan;
    }

    private decide(headers: Headers, type: TypeId, count: uint32, pending: mut<IdList<TypeRow>>): boolean {
        const kind = headers.types().kind(type);
        if (kind.same(kindCallable) || kind.same(kindInterface)) return true;
        for (let position: uint32 = 0; position < count; position += 1) {
            const part = partOf(headers, type, position);
            if (part === null) return true;
            const answer = this.known.lookup(part.position, 0);
            if (answer === null) pending.append(part);
            else if (answer === withLoan) return true;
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

    include(this: mut<Loans>, bindings: Bindings, headers: Headers, type: TypeId, site: Span, reports: mut<Reports>): boolean {
        if (this.lookup.lookup(type.position, 0) !== null) return true;
        const holds = this.holders.holds(headers, type, site, reports);
        if (holds === null) return false;
        if (!holds) {
            this.lookup.insert(type.position, 0, 0);
            return true;
        }
        const types = headers.types();
        const paths = expandOrigins(types.layouts, types, type, reports, site);
        if (paths === null) {
            if (reports.stopped()) return false;
            throw new Error("Missing loan paths for closed type");
        }
        if (rowCount(paths) === 0) throw new Error("Expected a loan in the type");
        if (!reports.admitWork(chargePublication, rowCount(paths), site)) return false;
        this.lookup.insert(type.position, 0, rowCount(this.stored) + 1);
        appendRow(this.stored, new Positions(bindings, headers, type, move(paths)));
        return true;
    }

    count(type: TypeId): uint32 {
        const row = this.lookup.lookup(type.position, 0);
        return row === null || row === 0 ? 0 : rowAt(this.stored, row - 1).count();
    }

    at(type: TypeId): borrow<Positions, this> {
        const row = this.lookup.lookup(type.position, 0);
        if (row === null || row === 0) throw new Error("Type has no loan positions");
        return rowAt(this.stored, row - 1);
    }
}

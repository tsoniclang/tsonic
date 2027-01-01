import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../../core/bodies/body.js";
import type { LentField, LoanFlow } from "../../loans/flow.js";
import type { ModuleConstantId } from "../../../core/storage/key.js";
import type { Field } from "../../../core/storage/layout.js";
import type { Slot, SlotId } from "../../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import { LentPart, type LoanEdge, SameLoan } from "../../loans/table.js";
import type { Program } from "../../rows/program.js";
import { type Facts, loanBoundaries } from "./facts.js";

export class LentSlot implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly slot: SlotId;

    constructor(body: uint32, slot: SlotId) {
        this.body = body;
        this.slot = slot;
    }
}

export type WholeSupplier = LentSlot | ModuleConstantId | LentField;

export class FieldSuppliers {
    whole: List<WholeSupplier>;
    projected: boolean;
    unresolved: boolean;

    constructor() {
        this.whole = createList<WholeSupplier>();
        this.projected = false;
        this.unresolved = false;
    }
}

// The path following the last dereference is empty for an exact reborrow.
// An arm has a step even when it counted as whole for replacement.
function sourceOf(program: Program, selected: Facts, edge: LoanEdge, result: mut<FieldSuppliers>): boolean {
    const lent = edge.relation;
    if (is<SameLoan>(lent)) {
        return true;
    }
    if (is<LentPart>(lent)) {
        result.projected = true;
        return false;
    }
    const rows: borrow<BodyRows> = selected.bodies.code(program, lent.body).body.rows;
    const place = rows.places.at(lent.place);
    if (place.steps.count === 0) {
        const root = place.root;
        if (is<Id<Slot>>(root)) {
            if (!rows.slots.at(root).content.owned()) {
                return true;
            }
            appendRow<WholeSupplier>(result.whole, new LentSlot(lent.body, root));
        } else {
            appendRow<WholeSupplier>(result.whole, root);
        }
    } else if (lent.steps === 0) {
        return true;
    } else {
        const field = selected.loans.terminalField(program, lent.body, rows, lent.place);
        if (field === null) {
            result.projected = true;
        } else {
            appendRow<WholeSupplier>(result.whole, field);
        }
    }
    return false;
}

class LoanSuppliers {
    private readonly outside: Uint32Vector;
    private seen: Uint32Vector;
    private pending: Uint32Vector;

    constructor(program: Program, selected: Facts) {
        const count = selected.loans.nodes.count();
        this.outside = loanBoundaries(program, selected);
        this.seen = zeros(count);
        this.pending = new Uint32Vector(count);
    }

    private add(this: mut<LoanSuppliers>, node: uint32): void {
        if (this.seen.at(node) === 0) {
            this.seen.replace(node, 1);
            this.pending.append(node);
        }
    }

    of(this: mut<LoanSuppliers>, program: Program, selected: Facts, field: Id<Field>): FieldSuppliers {
        let result = new FieldSuppliers();
        const loans: borrow<LoanFlow> = selected.loans;
        this.add(loans.nodes.field(field));
        for (let i: uint32 = 0; i < this.pending.count(); i += 1) {
            const node = this.pending.at(i);
            if (this.outside.at(node) !== 0 || loans.owned(node) || loans.firstTo(node) === 0) {
                result.unresolved = true;
            }
            if (node === loans.nodes.outside) {
                continue;
            }
            for (let cursor = loans.firstTo(node); cursor !== 0; cursor = loans.nextTo(cursor)) {
                const edge = loans.edge(cursor - 1);
                if (sourceOf(program, selected, edge, result)) {
                    this.add(edge.from);
                }
            }
        }
        while (this.pending.count() !== 0) {
            this.seen.replace(this.pending.pop(), 0);
        }
        if (rowCount(result.whole) === 0 && !result.projected) {
            result.unresolved = true;
        }
        return move(result);
    }
}

export function fieldSuppliers(program: Program, selected: Facts, fields: List<Id<Field>>): List<FieldSuppliers> {
    let results = createList<FieldSuppliers>();
    if (rowCount(fields) !== 0) {
        let suppliers = new LoanSuppliers(program, selected);
        for (let i: uint32 = 0; i < rowCount(fields); i += 1) {
            appendRow(results, suppliers.of(program, selected, rowAt(fields, i)));
        }
    }
    return move(results);
}

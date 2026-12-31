import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import type { Body, BodyRows } from "../../../core/bodies/body.js";
import type { LoanNodes } from "../../loans/nodes.js";
import type { LoanFlow } from "../../loans/flow.js";
import type { InstanceKey, ModuleConstantId } from "../../../core/storage/key.js";
import type { Field } from "../../../core/storage/layout.js";
import type { Slot, SlotId } from "../../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { TypeRow } from "../../../types/rows/type-rows.js";
import { type LentField, LoanPlaces } from "../../loans/place.js";
import type { LoanEdge } from "../../loans/table.js";
import type { Program } from "../../rows/program.js";
import type { Facts } from "./facts.js";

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

// A node can have both callers in the program and callers that supply an unknown loan.
function boundaries(program: Program, selected: Facts): Uint32Vector {
    const nodes: borrow<LoanNodes> = selected.loans.nodes;
    let result = zeros(nodes.count());
    result.replace(nodes.outside, 1);
    for (let i: uint32 = 0; i < selected.bodies.instances; i += 1) {
        if (!selected.index.entry(new Id<InstanceKey>(i))) {
            continue;
        }
        const body: borrow<Body> = selected.bodies.code(program, i).body;
        for (let j: uint32 = 0; j < body.inputs.count; j += 1) {
            result.replace(nodes.slot(i, body.at(body.inputs, j)), 1);
        }
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (program.types.open(type) || !selected.outside.gives(type)) {
            continue;
        }
        const fields = program.fieldsOf(type);
        if (fields !== null) {
            for (let j: uint32 = 0; j < fields.count; j += 1) {
                result.replace(nodes.field(program.at(fields, j)), 1);
            }
        }
    }
    return move(result);
}

// The path following the last dereference is empty for an exact reborrow.
// An arm has a step even when it counted as whole for replacement.
function sourceOf(program: Program, selected: Facts, edge: LoanEdge, result: mut<FieldSuppliers>): boolean {
    if (edge.same) {
        return true;
    }
    const lent = edge.place;
    if (lent === null) {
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
        const places = new LoanPlaces(program, selected.loans.nodes, rows, lent.body);
        const field = places.terminalField(lent.place);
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
        this.outside = boundaries(program, selected);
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

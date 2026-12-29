import type { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import {
    AggregateConstant,
    type Constant,
    type ConstantId,
    FilledConstant,
    TextConstant,
} from "@core/storage/constant";
import type { ModuleConstantKey } from "@core/storage/key";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { Cleanup } from "@core/storage/layout";
import type { BodyList } from "@program/rows/body-list";
import type { Selection } from "@program/targets/selection/selection";
import type { LoanFlow } from "@program/loans/flow";
import { attrAlign } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import { rowAt, rowCount } from "@platform/list";
import { kindArray, kindUnion } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Boxes } from "./box.js";
import { fieldAt, ownStruct } from "./class.js";
import { plainType } from "./shape.js";
import { dispatched, tagged } from "./union.js";

// Where a constant is.
class ConstantHome implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: ConstantHome): boolean {
        return this.label === other.label;
    }
}

export type { ConstantHome };

// Written where it is used.
export const homeInline = new ConstantHome("inline");
// A value of the module in static memory. It has only numbers inside.
export const homeStatic = new ConstantHome("static");
// In a block that the loop of the thread keeps.
export const homeKept = new ConstantHome("kept");

// Which values consist of bits, and which constants of them can stand in static memory.
export class Bits {
    private others: Uint32Vector;
    // A tagged union with a non-scalar arm has its own loan. Keep it out of static storage even inside another value.
    private tags: Uint32Vector;
    // By constant: its number among those that the loop keeps, or zero. Equal constants have one.
    private numbers: Uint32Vector;
    private last: uint32;
    private leaves: Uint32Vector;

    constructor(program: Program, selection: Selection, places: Graph, boxes: Boxes) {
        this.others = zeros(program.types.count());
        this.tags = zeros(program.types.count());
        for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
            const type = rowAt(selection.demand, i).subject;
            if (!is<Id<TypeRow>>(type)) {
                continue;
            }
            const position = type.position;
            if (boxes.has(type) || !simple(program, type)) {
                this.others.replace(position, 1);
            }
            if (tagged(program, type) && !plainType(program, type)) {
                this.tags.replace(position, 1);
            }
        }
        places.spread(this.others);
        places.spread(this.tags);
        this.numbers = zeros(program.values());
        this.last = 0;
        this.leaves = zeros(0);
        for (let position: uint32 = 0; position < program.values(); position += 1) {
            const id = new Id<Constant>(position);
            const home = this.home(program, id);
            // The loan of a union is a value of its own.
            if (!home.same(homeKept) || unionConstant(program, id)) {
                continue;
            }
            this.last += 1;
            this.numbers.replace(position, this.last);
        }
        let texts = false;
        for (let position: uint32 = 0; position < program.constants(); position += 1) {
            const value = program.constant(new Id<ModuleConstantKey>(position)).value;
            if (is<TextConstant>(program.value(value))) {
                texts = true;
            }
            const home = this.home(program, value);
            if (!home.same(homeKept) || this.numbers.at(value.position) !== 0) {
                continue;
            }
            this.last += 1;
            this.numbers.replace(value.position, this.last);
        }
        if (texts || this.last !== 0) {
            this.escaping(program, selection.bodies, selection.loans);
        }
    }

    // A stored loan can escape through a return, a field or outside code.
    confined(node: uint32): boolean {
        return this.leaves.count() === 0 || this.leaves.at(node) === 0;
    }

    private escaping(this: mut<Bits>, program: Program, bodies: BodyList, loans: LoanFlow): void {
        this.leaves = zeros(loans.nodes.count());
        this.leaves.replace(loans.nodes.outside, 1);
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            this.leaves.replace(loans.nodes.slots.result(program, bodies, body), 1);
        }
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const fields = program.fieldsOf(new Id<TypeRow>(i));
            if (fields === null) {
                continue;
            }
            for (let field: uint32 = 0; field < fields.count; field += 1) {
                this.leaves.replace(loans.nodes.field(program.at(fields, field)), 1);
            }
        }
        loans.towardsOrigins(this.leaves, zeros(loans.edgeCount()));
        for (let position: uint32 = 0; position < program.constants(); position += 1) {
            const id = new Id<ModuleConstantKey>(position);
            const value = program.constant(id).value;
            if (!is<TextConstant>(program.value(value)) || this.numbers.at(value.position) !== 0) {
                continue;
            }
            if (this.leaves.at(loans.nodes.constant(id)) === 0) {
                continue;
            }
            this.last += 1;
            this.numbers.replace(value.position, this.last);
        }
    }

    whole(type: TypeId): boolean {
        return this.others.at(type.position) === 0;
    }

    // Whether a constant can be copied into static memory.
    has(type: TypeId): boolean {
        return this.whole(type) && this.tags.at(type.position) === 0;
    }

    home(program: Program, id: ConstantId): ConstantHome {
        const row = program.value(id);
        if (is<TextConstant>(row) && this.numbers.at(id.position) !== 0) {
            return homeKept;
        }
        if (is<AggregateConstant>(row)) {
            return this.has(row.type) ? homeStatic : homeKept;
        }
        if (is<FilledConstant>(row)) {
            return this.has(row.type) ? homeStatic : homeKept;
        }
        return homeInline;
    }

    // By constant: not zero if the loop keeps it. A function that reads it needs the loop.
    kept(): borrow<Uint32Vector, this> {
        return this.numbers;
    }
    // The position in the loop of a constant that it keeps, and the first position behind all of them.
    position(id: ConstantId): uint32 {
        return this.numbers.at(id.position) - 1;
    }
    behind(): uint32 {
        return this.last;
    }
}

function unionConstant(program: Program, id: ConstantId): boolean {
    const row = program.value(id);
    return is<AggregateConstant>(row) && program.types.kind(row.type).same(kindUnion);
}

// The graph accounts for the contents of an array, a union or a struct.
function simple(program: Program, type: TypeId): boolean {
    const kind = program.types.kind(type);
    // Dispatch values carry an origin even when the current arm is absent.
    if (dispatched(kind)) {
        return false;
    }
    if (kind.same(kindUnion) || kind.same(kindArray) || plainType(program, type)) {
        return true;
    }
    if (!ownStruct(program, type)) {
        return false;
    }
    // A wider native alignment can put the arm in a block. It then needs a copy and an end.
    const row = program.classLayout(type);
    if (row !== null) {
        const request = program.attributes.find(row.origin, attrAlign);
        if (request !== null && program.attributes.alignment(request) > 8) {
            return false;
        }
    }
    const fields = program.fieldsOf(type);
    // A type that no value of the running program has.
    if (fields === null) {
        return false;
    }
    for (let position: uint32 = 0; position < fields.count; position += 1) {
        if (!fieldAt(program, type, position).content.owned()) {
            return false;
        }
    }
    const cleanup = program.cleanup(type);
    return !is<Cleanup>(cleanup) || cleanup.hook === null;
}

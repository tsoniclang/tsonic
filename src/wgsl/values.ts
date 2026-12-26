import { InputSlot, type Slot } from "../core/storage/slot.js";
import { mutablePassing } from "../types/rows/type-rows.js";
import type { Verified } from "../core/bodies/verified.js";
import { concat, decimal } from "./tree.js";
import { Id } from "../base/identity/id.js";
import type { BodyRows } from "../core/bodies/body.js";
import { type Constant, type ConstantId, AbsentConstant, ScalarConstant } from "../core/storage/constant.js";
import type { ModuleConstantKey } from "../core/storage/key.js";
import { stepType, ArmStep, ElementStep, FieldStep, type Operand, type PlaceId, TargetStep, type Taken } from "../core/storage/place.js";
import { type borrow, type ImplicitlyCopyable, is, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt } from "../platform/list.js";
import type { Program } from "../program/rows/program.js";
import type { TypeId } from "../types/rows/type-rows.js";
import { literal } from "./numbers.js";

export class Address implements ImplicitlyCopyable {
    readonly text: string;
    readonly valid: string;
    constructor(text: string, valid: string) { this.text = text; this.valid = valid; }
}

export function arm(program: Program, union: TypeId, type: TypeId): uint32 | null {
    for (let i: uint32 = 0; i < program.types.alternativeCount(union); i += 1) {
        if (program.types.alternative(union, i).same(type)) return i;
    }
    return null;
}

export class Values {
    readonly program: borrow<Program, program>;
    readonly code: borrow<Verified, code>;
    readonly rows: borrow<BodyRows, code>;
    loans: List<Address>;
    flush: List<string>;
    constructor(program: Program, code: Verified) {
        this.code = code;
        const rows: borrow<BodyRows> = code.body.rows;
        this.program = program;
        this.rows = rows;
        this.loans = createList<Address>();
        this.flush = createList<string>();
        for (let i: uint32 = 0; i < rows.slots.count(); i += 1) {
            const slot = rows.slots.at(new Id<Slot>(i));
            const indirect = is<InputSlot>(slot.role) && slot.content.same(mutablePassing);
            const name = indirect ? concat("(*a", concat(decimal(i), ")")) : concat("v", decimal(i));
            appendRow(this.loans, new Address(name, ""));
            appendRow(this.flush, "");
        }
    }

    constant(id: ConstantId): string | null {
        const row = this.program.rows.constants.at(id);
        if (is<AbsentConstant>(row)) return "0u";
        if (!is<ScalarConstant>(row)) return null;
        return literal(row.value.kind, row.value.bits.low);
    }

    taken(value: Taken): string | null {
        if (is<Id<Constant>>(value)) return this.constant(value);
        return rowAt(this.loans, value.position).text;
    }

    after(id: PlaceId): string {
        const root = this.rows.places.at(id).root;
        return is<Id<ModuleConstantKey>>(root) ? "" : rowAt(this.flush, root.position);
    }

    place(id: PlaceId): Address | null {
        const path = this.rows.places.at(id);
        const root = path.root;
        if (is<Id<ModuleConstantKey>>(root)) {
            const item = this.constant(this.program.rows.moduleConstants.at(root).value);
            return item === null || path.steps.count !== 0 ? null : new Address(item, "");
        }
        const base = rowAt(this.loans, root.position);
        let text = base.text;
        let valid = base.valid;
        let type = this.rows.slots.at(root).type;
        for (let i: uint32 = 0; i < path.steps.count; i += 1) {
            const step = this.rows.steps.at(this.rows.pool.at(path.steps, i));
            if (is<FieldStep>(step)) text = concat(text, concat(".f", decimal(step.position)));
            else if (is<ElementStep>(step)) {
                const index = this.taken(step.index);
                if (index === null) return null;
                const bound = step.bound;
                const saved = bound === null ? index : concat("index", decimal(bound));
                text = concat(text, concat(concat("[", saved), "]"));
                if (bound !== null) valid = concat(valid, concat((valid === "" ? "" : " && "), concat("ok", decimal(bound))));
            } else if (is<ArmStep>(step)) {
                const index = arm(this.program, type, step.type);
                if (index === null) return null;
                text = concat(text, concat(".f", decimal(index)));
            } else if (!is<TargetStep>(step)) return null;
            type = stepType(step);
        }
        return new Address(text, valid);
    }

    operand(value: Operand): string | null {
        if (is<Id<Constant>>(value)) return this.constant(value);
        const address = this.place(value);
        return address === null || address.valid !== "" ? null : address.text;
    }
}

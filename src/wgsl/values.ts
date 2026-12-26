import { appendText, createText, finishText } from "../platform/unicode.js";
import type { Types } from "./types.js";
import { kindUnion } from "../types/domains/domains.js";
import { InputSlot, type Slot } from "../core/storage/slot.js";
import { mutablePassing } from "../types/rows/type-rows.js";
import type { Verified } from "../core/bodies/verified.js";
import { concat, decimal } from "./tree.js";
import { Id } from "../base/identity/id.js";
import type { BodyRows } from "../core/bodies/body.js";
import { type Constant, type ConstantId, AbsentConstant, AggregateConstant, FilledConstant, ScalarConstant } from "../core/storage/constant.js";
import type { ModuleConstantKey } from "../core/storage/key.js";
import { stepType, ArmStep, ElementStep, FieldStep, type Operand, type PlaceId, TargetStep, type Taken } from "../core/storage/place.js";
import { type borrow, type ImplicitlyCopyable, is, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt } from "../platform/list.js";
import type { Program } from "../program/rows/program.js";
import type { TypeId } from "../types/rows/type-rows.js";
import { literal, scalar } from "./numbers.js";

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
    readonly types: borrow<Types, types>;
    readonly program: borrow<Program, program>;
    readonly code: borrow<Verified, code>;
    readonly rows: borrow<BodyRows, code>;
    loans: List<Address>;
    flush: List<string>;
    constructor(program: Program, code: Verified, types: Types) {
        this.types = types;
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
        if (is<ScalarConstant>(row)) {
            const name = scalar(row.value.kind);
            if (name === null || (name === "f32" && !this.types.profile.exactFloat)) return null;
            return literal(row.value.kind, row.value.bits.low);
        }
        if (is<FilledConstant>(row)) {
            const name = this.types.name(row.type);
            if (name === null) return null;
            if (row.changes.count === 0) return concat(name, "()");
            const count = this.program.types.size(this.program.types.extent(row.type));
            if (count === null || count > this.types.profile.budget) return null;
            const part = this.types.name(this.program.types.argument(row.type, 0));
            if (part === null) return null;
            let args = createText();
            let next: uint32 = 0;
            for (let i: uint32 = 0; i < count; i += 1) {
                let value = concat(part, "()");
                if (next < row.changes.count) {
                    const change = this.program.rows.changes.at(this.program.rows.pool.at(row.changes, next));
                    if (change.position === i) {
                        const item = this.constant(change.value);
                        if (item === null) return null;
                        value = item;
                        next += 1;
                    }
                }
                if (i !== 0) appendText(args, ", ");
                appendText(args, value);
            }
            return concat(name, concat("(", concat(finishText(args), ")")));
        }
        if (!is<AggregateConstant>(row) || this.program.types.kind(row.type).same(kindUnion)) return null;
        const name = this.types.name(row.type);
        if (name === null) return null;
        let args = createText();
        for (let i: uint32 = 0; i < row.components.count; i += 1) {
            const value = this.constant(this.program.rows.pool.at(row.components, i));
            if (value === null) return null;
            if (i !== 0) appendText(args, ", ");
            appendText(args, value);
        }
        return concat(name, concat("(", concat(finishText(args), ")")));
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
        let text = "";
        let valid = "";
        let type = path.type;
        if (is<Id<ModuleConstantKey>>(root)) {
            const entry = this.program.rows.moduleConstants.at(root);
            type = entry.type;
            const item = this.constant(entry.value);
            if (item === null) return null;
            text = item;
        } else {
            const base = rowAt(this.loans, root.position);
            text = base.text;
            valid = base.valid;
            type = this.rows.slots.at(root).type;
        }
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

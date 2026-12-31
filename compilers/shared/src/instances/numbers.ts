import type { Arena } from "../base/identity/arena.js";
import { Id } from "../base/identity/id.js";
import { Table } from "../base/identity/table.js";
import type { BodyRows } from "../core/bodies/body.js";
import type { ClosureBuild } from "../core/operations/build.js";
import { type Call, EvaluationTarget } from "../core/operations/call.js";
import { Arithmetic, Compare, Convert, type OpenCompute, Unary } from "../core/operations/compute.js";
import { type Constant, ScalarConstant, StaticConstant } from "../core/storage/constant.js";
import { ModuleConstantKey } from "../core/storage/key.js";
import { type Operand, type Place, type PlaceId, type Taken, TargetStep } from "../core/storage/place.js";
import { CaptureSlot, constantSlot, Slot, type SlotId, SlotUse } from "../core/storage/slot.js";
import { Copy, Write } from "../core/operations/transfer.js";
import type { NumericBits } from "../platform/bits.js";
import { Error, is, type borrow, type mut, type uint32 } from "../platform/core.js";
import { Calculation, IntegerOverflow } from "../types/domains/arithmetic.js";
import { kindUInt32, kindChar, kindBoolean, kindString, kindArray, numeric } from "../types/domains/domains.js";
import { arithmeticFails, conversionFails, isMinimum, shiftWidth } from "../types/builtins/faults.js";
import type { Types } from "../types/formation/formation.js";
import { OpenNumber } from "../types/builtins/open-numbers.js";
import {
    compareTruth,
    compareText,
    Relation,
    NumericConversion,
    NumericOperation,
    platformPower,
} from "../types/domains/operators.js";
import type { TypeId, TypeRow } from "../types/rows/type-rows.js";
import type { Relocation } from "./relocate.js";

export class InvalidShift {
    readonly width: uint32;
    readonly count: uint32;

    constructor(width: uint32, count: uint32) {
        this.width = width;
        this.count = count;
    }
}

// The operation of the closed type. The operands are still those of the template.
export function closed(types: Types, map: Relocation, op: OpenCompute): Arithmetic | Unary | Compare | Convert {
    const type = types.representation(map.type(op.operation.type));
    const right = op.right;
    const form = op.operation.form;
    if (is<Relation>(form) && right !== null) {
        const kind = types.kind(type);
        if (kind.same(kindChar)) {
            const domain = types.numericDomain(types.existingPrimitive(kindUInt32));
            return new Compare(op.result, form, domain, op.left, right);
        }
        if (kind.same(kindString)) {
            return new Compare(op.result, form, compareText, op.left, right);
        }
        if (kind.same(kindBoolean)) {
            return new Compare(op.result, form, compareTruth, op.left, right);
        }
    }
    const destination = is<Id<TypeRow>>(form) ? types.numericDomain(map.type(form)) : null;
    const operand = op.left;
    const source = destination !== null && is<Id<Constant>>(operand) ? map.literal(operand, op.operation.type) : type;
    const operation = op.operation.close(types.numericDomain(source), destination);
    if (is<NumericConversion>(operation)) {
        return new Convert(op.result, operation, op.left, op.fails);
    }
    if (is<NumericOperation>(operation)) {
        return right === null
            ? new Unary(op.result, operation, op.left)
            : new Arithmetic(op.result, operation, op.left, right, op.fails);
    }
    if (right === null) {
        throw new Error("Expected two operands");
    }
    return new Compare(op.result, operation.relation, operation.domain, op.left, right);
}

// The number of elements of an array, if the type says it.
export function length(types: Types, type: TypeId): uint32 | null {
    return types.kind(type).same(kindArray) ? types.size(types.extent(type)) : null;
}

// Numeric operations always produce a fresh temporary. A constant of the body has the value of its only write, and a write to
// any other named place supplies no proof.
export class Numbers {
    private readonly constants: borrow<Arena<Constant>, constants>;
    private readonly rows: borrow<BodyRows, rows>;
    private facts: Table<Slot, NumericBits | null>;

    constructor(constants: Arena<Constant>, rows: BodyRows) {
        this.constants = constants;
        this.rows = rows;
        this.facts = new Table<Slot, NumericBits | null>();
    }

    // The slot, if the place is the whole of it. A capture can be a borrow, and is read through it.
    private whole(id: PlaceId): SlotId | null {
        const place = this.rows.places.at(id);
        const root = place.root;
        if (!is<Id<Slot>>(root)) {
            return null;
        }
        if (place.steps.count === 0) {
            return root;
        }
        const borrowed = is<CaptureSlot>(this.rows.slots.at(root).role) && place.steps.count === 1;
        return borrowed && is<TargetStep>(this.rows.steps.at(this.rows.pool.at(place.steps, 0))) ? root : null;
    }

    private taken(types: Types, map: Relocation, input: Taken): NumericBits | null {
        if (is<Id<Slot>>(input)) {
            const role = this.rows.slots.at(input).role;
            if (is<CaptureSlot>(role)) {
                return map.captureValue(role.position);
            }
            return input.position < this.facts.count() ? this.facts.at(input) : null;
        }
        const row = this.constants.at(input);
        if (is<ScalarConstant>(row)) {
            return row.value.bits;
        }
        if (is<StaticConstant>(row)) {
            const value = types.staticValue(map.type(row.term));
            return is<string>(value) ? null : value.bits;
        }
        if (is<OpenNumber>(row)) {
            return row.value(types.numericDomain(map.type(row.type))).bits;
        }
        return null;
    }

    value(types: Types, map: Relocation, input: Operand): NumericBits | null {
        if (is<Id<Constant>>(input)) {
            return this.taken(types, map, input);
        }
        const place: borrow<Place> = this.rows.places.at(input);
        const root = place.root;
        if (is<Id<ModuleConstantKey>>(root) && place.steps.count === 0) {
            return map.constantValue(root);
        }
        const slot = this.whole(input);
        return slot === null ? null : this.taken(types, map, slot);
    }

    // The value of an operand that was evaluated for this application.
    called(this: mut<Numbers>, map: Relocation, call: Call): void {
        const result = call.result;
        const target = call.target;
        if (!is<EvaluationTarget>(target) || result === null) {
            return;
        }
        const bits = map.answerValue(target);
        this.record(result, bits);
    }

    // What an arrow gets from this body. The body of the arrow comes later.
    enclosed(types: Types, map: mut<Relocation>, op: ClosureBuild): void {
        for (let i: uint32 = 0; i < op.captures.count; i += 1) {
            const capture = this.rows.captures.at(this.rows.pool.at(op.captures, i));
            const bits = this.value(types, map, capture.source);
            if (bits !== null) {
                map.captured(op.body, i, bits);
            }
        }
    }

    // The value of an input of a call.
    input(types: Types, map: Relocation, call: Call, position: uint32): NumericBits | null {
        return this.taken(types, map, this.rows.taken.at(this.rows.pool.at(call.inputs, position)));
    }

    // The number of elements of the first input of a call.
    extent(types: Types, map: Relocation, call: Call): uint32 | null {
        const source = this.rows.taken.at(this.rows.pool.at(call.inputs, 0));
        return is<Id<Slot>>(source) ? length(types, map.type(this.rows.slots.at(source).type)) : null;
    }

    // Whether an input of a call is known to be the least number of its domain.
    least(types: Types, map: Relocation, call: Call, position: uint32): boolean {
        const input = this.rows.taken.at(this.rows.pool.at(call.inputs, position));
        const slot = is<Id<Slot>>(input) ? this.rows.slots.at(input) : null;
        const row = is<Id<Constant>>(input) ? this.constants.at(input) : null;
        const type =
            slot !== null
                ? slot.type
                : is<ScalarConstant>(row)
                  ? row.type
                  : is<StaticConstant>(row)
                    ? row.type
                    : is<OpenNumber>(row)
                      ? row.type
                      : null;
        const domain = type === null ? null : numeric(types.kind(map.type(type)));
        const bits = this.taken(types, map, input);
        return domain !== null && bits !== null && isMinimum(domain, bits);
    }

    private record(this: mut<Numbers>, slot: SlotId, bits: NumericBits | null): void {
        if (bits === null) {
            return;
        }
        while (this.facts.count() <= slot.position) {
            this.facts.append(null);
        }
        this.facts.exchange(slot, bits);
    }

    // The value goes on into a constant of the body, and from there into the temporary of a read.
    transferred(this: mut<Numbers>, types: Types, map: Relocation, op: Copy | Write): void {
        if (is<Copy>(op)) {
            const bits = this.value(types, map, op.place);
            this.record(op.result, bits);
            return;
        }
        const slot = this.whole(op.place);
        if (slot === null) {
            return;
        }
        const role = this.rows.slots.at(slot).role;
        if (!is<SlotUse>(role) || !role.same(constantSlot)) {
            return;
        }
        const bits = this.taken(types, map, op.value);
        this.record(slot, bits);
    }

    pair(
        this: mut<Numbers>,
        types: Types,
        map: mut<Relocation>,
        op: Arithmetic,
        position: uint32,
    ): InvalidShift | IntegerOverflow | null {
        const operation = new NumericOperation(op.operator, op.domain, op.policy);
        const left = this.value(types, map, op.left);
        const right = this.value(types, map, op.right);
        const width = shiftWidth(operation);
        if (width !== null && right !== null && right.word3 >= width) {
            return new InvalidShift(width, right.word3);
        }
        if (left !== null && right !== null && !platformPower(op.operator, op.domain)) {
            let calculation = new Calculation();
            const result = calculation.calculate(operation, left, right);
            if (is<IntegerOverflow>(result)) {
                return result;
            }
            this.record(op.result, result);
            if (op.fails && result !== null) {
                map.prove(position);
            }
        } else if (op.fails && !arithmeticFails(operation, right)) {
            map.prove(position);
        }
        return null;
    }

    single(
        this: mut<Numbers>,
        types: Types,
        map: mut<Relocation>,
        op: Convert | Unary,
        position: uint32,
    ): IntegerOverflow | null {
        let calculation = new Calculation();
        if (is<Convert>(op)) {
            const bits = this.value(types, map, op.operand);
            if (bits === null) {
                // With an open type it can fail in another member of the bound.
                if (op.fails && !conversionFails(new NumericConversion(op.from, op.to, op.policy), null)) {
                    map.prove(position);
                }
                return null;
            }
            const result = calculation.convert(bits, op.from, op.to);
            this.record(op.result, result);
            if (op.fails && result !== null) {
                map.prove(position);
            }
        } else {
            const bits = this.value(types, map, op.operand);
            if (bits !== null) {
                const operation = new NumericOperation(op.operator, op.domain, op.policy);
                const result = calculation.calculate(operation, bits, null);
                if (is<IntegerOverflow>(result)) {
                    return result;
                }
                this.record(op.result, result);
            }
        }
        return null;
    }
}

import type { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { Table } from "../base/table.js";
import type { BodyRows } from "../core/body.js";
import type { Call } from "../core/call.js";
import { Arithmetic, Compare, Convert, type OpenCompute, Unary } from "../core/compute.js";
import { type Constant, ScalarConstant, StaticConstant } from "../core/constant.js";
import type { Operand } from "../core/place.js";
import { Slot, type SlotId } from "../core/slot.js";
import type { NumericDomain } from "../names/standard.js";
import type { NumericBits } from "../platform/bits.js";
import { Error, is, type borrow, type mut, type uint32 } from "../platform/core.js";
import { Calculation } from "../types/arithmetic.js";
import { numeric } from "../types/domains.js";
import { arithmeticFails, conversionFails, isMinimum, shiftWidth } from "../types/faults.js";
import type { Types } from "../types/formation.js";
import { OpenNumber } from "../types/open-numbers.js";
import { NumericConversion, NumericOperation } from "../types/operators.js";
import type { TypeId } from "../types/type-rows.js";
import type { Relocation } from "./relocate.js";

export class InvalidShift {
    readonly width: uint32;
    readonly count: uint32;

    constructor(width: uint32, count: uint32) {
        this.width = width;
        this.count = count;
    }
}

function domainOf(types: Types, map: Relocation, type: TypeId): NumericDomain {
    const domain = numeric(types.kind(map.type(type)));
    if (domain === null) throw new Error("Expected a numeric type");
    return domain;
}

// The operation of the closed type. The operands are still those of the template.
export function closed(types: Types, map: Relocation, op: OpenCompute): Arithmetic | Unary | Compare | Convert {
    const operation = op.operation.close(domainOf(types, map, op.operation.type));
    const right = op.right;
    if (is<NumericConversion>(operation)) return new Convert(op.result, operation, op.left, op.fails);
    if (is<NumericOperation>(operation)) {
        return right === null ? new Unary(op.result, operation, op.left, op.fails) : new Arithmetic(op.result, operation, op.left, right, op.fails);
    }
    if (right === null) throw new Error("Expected two operands");
    return new Compare(op.result, operation.relation, operation.domain, op.left, right);
}

// Numeric operations always produce a fresh temporary. A write to a named place supplies no proof.
export class Numbers {
    private readonly constants: borrow<Arena<Constant>, constants>;
    private readonly rows: borrow<BodyRows, rows>;
    private facts: Table<Slot, NumericBits | null>;

    constructor(constants: Arena<Constant>, rows: BodyRows) {
        this.constants = constants;
        this.rows = rows;
        this.facts = new Table<Slot, NumericBits | null>();
    }

    value(types: Types, map: Relocation, input: Operand): NumericBits | null {
        if (is<Id<Constant>>(input)) {
            const row = this.constants.at(input);
            if (is<ScalarConstant>(row)) return row.value.bits;
            if (is<StaticConstant>(row)) return types.staticValue(map.type(row.term)).bits;
            if (is<OpenNumber>(row)) return row.value(domainOf(types, map, row.type)).bits;
            return null;
        }
        const place = this.rows.places.at(input);
        const root = place.root;
        if (!is<Id<Slot>>(root) || place.steps.count !== 0 || root.position >= this.facts.count()) return null;
        return this.facts.at(root);
    }

    // Whether an input of a call is known to be the least number of its domain.
    least(types: Types, map: Relocation, call: Call, position: uint32): boolean {
        const input = this.rows.taken.at(this.rows.pool.at(call.inputs, position));
        const slot = is<Id<Slot>>(input) ? this.rows.slots.at(input) : null;
        const row = is<Id<Constant>>(input) ? this.constants.at(input) : null;
        const type = slot !== null ? slot.type : is<ScalarConstant>(row) ? row.type : is<StaticConstant>(row) ? row.type
            : is<OpenNumber>(row) ? row.type : null;
        const domain = type === null ? null : numeric(types.kind(map.type(type)));
        const bits = is<Id<Constant>>(input) ? this.value(types, map, input)
            : input.position < this.facts.count() ? this.facts.at(input) : null;
        return domain !== null && bits !== null && isMinimum(domain, bits);
    }

    private record(this: mut<Numbers>, slot: SlotId, bits: NumericBits | null): void {
        if (bits === null) return;
        while (this.facts.count() <= slot.position) this.facts.append(null);
        this.facts.exchange(slot, bits);
    }

    pair(this: mut<Numbers>, types: Types, map: mut<Relocation>, op: Arithmetic, position: uint32): InvalidShift | null {
        const operation = new NumericOperation(op.operator, op.domain, op.policy);
        const left = this.value(types, map, op.left);
        const right = this.value(types, map, op.right);
        const width = shiftWidth(operation);
        if (width !== null && right !== null && right.low >= width) return new InvalidShift(width, right.low);
        if (left !== null && right !== null) {
            let calculation = new Calculation();
            const result = calculation.calculate(op.operator, op.domain, op.policy, left, right);
            this.record(op.result, result);
            if (op.fails && result !== null) map.prove(position);
        } else if (op.fails && !arithmeticFails(operation, left, right)) map.prove(position);
        return null;
    }

    single(this: mut<Numbers>, types: Types, map: mut<Relocation>, op: Convert | Unary, position: uint32): void {
        let calculation = new Calculation();
        if (is<Convert>(op)) {
            const bits = this.value(types, map, op.operand);
            if (bits === null) {
                // With an open type it can fail in another member of the bound.
                if (op.fails && !conversionFails(new NumericConversion(op.from, op.to, op.policy), null)) map.prove(position);
                return;
            }
            const result = calculation.convert(bits, op.from, op.to, op.policy);
            this.record(op.result, result);
            if (op.fails && result !== null) map.prove(position);
        } else {
            const bits = this.value(types, map, op.operand);
            if (bits === null) return;
            const result = calculation.calculate(op.operator, op.domain, op.policy, bits, null);
            this.record(op.result, result);
            if (op.fails && result !== null) map.prove(position);
        }
    }
}

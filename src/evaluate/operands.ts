import { kindUnion, numeric } from "../types/domains.js";
import type { Calls } from "./slots.js";
import type { Action } from "../check/action-columns.js";
import { type NodeId } from "../syntax/node.js";
import { type TypeId } from "../types/type-rows.js";
import type { Reports } from "../diagnostics/reports.js";
import { EvaluationSite } from "../diagnostics/trail.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { rowCount, type List } from "../platform/list.js";
import type { Calculation } from "../types/arithmetic.js";
import { type Types } from "../types/formation.js";
import type { NumericBits } from "../platform/bits.js";
import { absent, aggregate, constantText, constantValue, logical, scalar, type RuntimeValue } from "../types/value.js";

export class InputMode implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 6) throw new Error("Unknown evaluation input");
        this.code = code;
    }

    owning(): boolean { return this.code === 1; }
    needsCell(): boolean { return this.code >= 2; }
    location(): boolean { return this.code >= 3; }
    argument(): boolean { return this.code === 4 || this.code === 5; }
    exclusive(): boolean { return this.code === 5; }
    installation(): boolean { return this.code === 6; }

    forwarded(): InputMode { return this.location() ? locationInput : this; }
}

export const valueInput = new InputMode(0);
export const ownerInput = new InputMode(1);
export const projectionInput = new InputMode(2);
export const locationInput = new InputMode(3);
export const readInput = new InputMode(4);
export const mutableInput = new InputMode(5);
export const bindingInput = new InputMode(6);

export function number(value: RuntimeValue): NumericBits {
    const item = scalar(value);
    if (item === null || !item.kind.numeric()) throw new Error("Expected numeric operand");
    return item.bits;
}

export function equal(calls: Calls, types: Types, first: Action, left: RuntimeValue, right: RuntimeValue, calculation: mut<Calculation>): boolean {
    if (absent(left)) return absent(right);
    const test = logical(left);
    if (test !== null) {
        const other = logical(right);
        return other !== null && test === other;
    }
    if (absent(right) || logical(right) !== null) return false;
    const item = constantValue(left);
    const text = item === null ? null : constantText(item);
    if (text !== null) {
        const peer = constantValue(right);
        const other = peer === null ? null : constantText(peer);
        return other !== null && text === other;
    }
    const a = aggregate(left);
    const b = aggregate(right);
    if (a !== null && !a.array && b !== null && !b.array) return calls.products.at(a).sameIdentity(calls.products.at(b));
    const domain = numeric(types.kind(first.type));
    if (domain === null) throw new Error("Wrong equality operands");
    return calculation.equal(number(left), number(right), domain);
}

export function matches(types: Types, matched: TypeId, value: RuntimeValue, site: EvaluationSite, reports: mut<Reports>): boolean | null {
    const actual = types.valueType(value);
    if (!types.kind(matched).same(kindUnion)) return matched.position === actual.position;
    for (let index: uint32 = 0; index < types.alternativeCount(matched); index += 1) {
        if (!reports.admitOperation(site)) return null;
        if (types.alternative(matched, index).position === actual.position) return true;
    }
    return false;
}

export const scalarBytes: uint32 = 16;
export const frameBytes: uint32 = 16 + 3 * scalarBytes;
export const scratchBytes: uint32 = 8 * scalarBytes;

export class Temporary {
    readonly source: NodeId;
    value: RuntimeValue | null;
    prepared: uint32 | null;

    constructor(source: NodeId, value: RuntimeValue) {
        this.prepared = null;
        this.source = source;
        this.value = value;
    }
}

export function temporaryCount(rows: List<Temporary> | null): uint32 {
    return rows === null ? 0 : rowCount(rows);
}

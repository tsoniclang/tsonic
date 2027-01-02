// The template sees everything a selected native operation can do.
// The instance uses the original contract of its one recorded winner.
import { type borrow, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Place } from "../../signatures/types/publication.js";
import { type Condition, Residual } from "../../source/conditions.js";
import {
    CallRule,
    CallTiming,
    ExternalRules,
    Failures,
    InputRules,
    OperationPlatform,
    OperationRule,
    OperationSupport,
    ParameterRule,
    Passing,
    PlaceRule,
    type RulesId,
} from "../../source/external.js";
import { AllowedNumber, AllowedText, type AllowedValue, type Write, Writes } from "../../source/facts.js";
import type { DeclaredCall } from "./calls.js";

function samePosition(left: uint32 | null, right: uint32 | null): boolean {
    return left === null ? right === null : right !== null && left === right;
}

function sameText(left: string | null, right: string | null): boolean {
    return left === null ? right === null : right !== null && left === right;
}

function sameCondition(left: Condition, right: Condition): boolean {
    if (left === null || right === null) {
        return left === null && right === null;
    }
    if (is<Residual>(left)) {
        return is<Residual>(right) && left.text === right.text;
    }
    return !is<Residual>(right);
}

function sameValue(left: AllowedValue, right: AllowedValue): boolean {
    if (is<AllowedText>(left)) {
        return is<AllowedText>(right) && left.text === right.text;
    }
    if (is<AllowedNumber>(left)) {
        return is<AllowedNumber>(right) && left.value === right.value;
    }
    return !is<AllowedText>(right) && !is<AllowedNumber>(right) && left.value === right.value;
}

function calls(left: CallRule, right: CallRule): CallRule {
    const timing = new CallTiming(left.later || right.later, left.overlapping || right.overlapping);
    return new CallRule(
        left.stated && right.stated,
        timing,
        left.refusal ?? right.refusal,
        left.kernel || right.kernel,
        left.foreign || right.foreign,
    );
}

function writes(left: Write, right: Write): Write {
    return left.whole() || !right.changes() ? left : right;
}

function input(left: ParameterRule, right: ParameterRule): ParameterRule | null {
    if (!left.sameExecutor(right)) {
        return null;
    }
    const x = left.bound;
    const y = right.bound;
    if (x === null ? y !== null : y === null || !x.same(y)) {
        return null;
    }
    if (
        left.plain !== right.plain ||
        !samePosition(left.byteCount, right.byteCount) ||
        !sameCondition(left.condition, right.condition)
    ) {
        return null;
    }
    if (left.limited() !== right.limited() || left.valueCount() !== right.valueCount()) {
        return null;
    }
    let values = createList<AllowedValue>();
    for (let i: uint32 = 0; i < left.valueCount(); i += 1) {
        const a = left.value(i);
        const b = right.value(i);
        if (a === null || b === null || !sameValue(a, b)) {
            return null;
        }
        appendRow(values, a);
    }
    const change = new Writes(writes(left.normal, right.normal), writes(left.failure, right.failure));
    const passing = new Passing(left.retained || right.retained, left.plain, left.byteCount, x, left.executor);
    return new ParameterRule(
        change,
        passing,
        left.condition,
        calls(left.calls, right.calls),
        left.limited() ? move(values) : null,
    );
}

function effects(a: OperationRule, b: OperationRule): OperationRule | null {
    if (!sameText(a.condition, b.condition) || !sameText(a.unsupported, b.unsupported)) {
        return null;
    }
    const ends = a.ends;
    const other = b.ends;
    if (ends === null ? other !== null : other === null || ends !== other) {
        return null;
    }
    const x = a.device;
    const y = b.device;
    if (x === null || y === null) {
        if (x !== null || y !== null) {
            return null;
        }
    } else if (!sameText(x.role, y.role) || x.place !== y.place || !sameText(x.feature, y.feature)) {
        return null;
    }
    const failure = new Failures(
        a.mayFail || b.mayFail,
        a.executionMayFail || b.executionMayFail,
        a.closeMayFail || b.closeMayFail,
    );
    const support = new OperationSupport(
        a.statedRequires && b.statedRequires,
        a.condition,
        a.unsupported,
        null,
        a.fixed && b.fixed,
    );
    const platform = new OperationPlatform(
        x,
        null,
        a.noResultCalls && b.noResultCalls,
        a.needsExecutor || b.needsExecutor,
        a.reenters || b.reenters,
    );
    return new OperationRule(failure, a.ends, a.independent && b.independent, support, platform);
}

function joined(left: ExternalRules, right: ExternalRules): ExternalRules | null {
    const rule = effects(left.effects, right.effects);
    if (rule === null || left.parameterCount() !== right.parameterCount()) {
        return null;
    }
    const a: borrow<ParameterRule | null> = left.receiver;
    const b: borrow<ParameterRule | null> = right.receiver;
    const receiver = a === null || b === null ? null : input(a, b);
    if (receiver === null && (a !== null || b !== null)) {
        return null;
    }
    let parameters = createList<ParameterRule>();
    for (let i: uint32 = 0; i < left.parameterCount(); i += 1) {
        const parameter = input(left.parameter(i), right.parameter(i));
        if (parameter === null) {
            return null;
        }
        appendRow(parameters, move(parameter));
    }
    let places = createList<PlaceRule>();
    if (left.inputs.placeCount() !== right.inputs.placeCount()) {
        return null;
    }
    for (let i: uint32 = 0; i < left.inputs.placeCount(); i += 1) {
        const place = left.inputs.placeAt(i);
        const other = right.inputs.placeAt(i);
        if (place.number !== other.number) {
            return null;
        }
        appendRow(places, new PlaceRule(place.number, calls(place.calls, other.calls)));
    }
    return new ExternalRules(
        left.id,
        left.described,
        rule,
        move(receiver),
        new InputRules(move(parameters), move(places)),
    );
}

export function combined(headers: mut<Headers>, winners: List<DeclaredCall>, first: RulesId): RulesId | null {
    let rules = headers.rules(first).copied();
    for (let i: uint32 = 1; i < rowCount(winners); i += 1) {
        const id = rowAt(winners, i).target.header.external;
        if (id === null) {
            throw new Error("Expected an external overload");
        }
        if (headers.placeCount(first) !== headers.placeCount(id)) {
            return null;
        }
        for (let j: uint32 = 0; j < headers.placeCount(first); j += 1) {
            const original = headers.place(first, j);
            const part = headers.place(id, j);
            if (
                !samePosition(original.number, part.number) ||
                !original.access.same(part.access) ||
                original.given !== part.given
            ) {
                return null;
            }
        }
        const next = joined(rules, headers.rules(id));
        if (next === null) {
            return null;
        }
        rules = move(next);
    }
    let result = createList<Place>();
    for (let i: uint32 = 0; i < headers.placeCount(first); i += 1) {
        appendRow(result, headers.place(first, i));
    }
    const id = headers.contract(move(rules));
    headers.split(id, move(result));
    return id;
}

import type { ScalarFacts } from "../evaluate/constants.js";
import { floating } from "../model/core.js";
import type { NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { comparison, integerOnly, type NumericOperator, shift } from "../model/operators.js";
import type { mut } from "../platform/core.js";
import type { NodeKind, Syntax } from "../syntax/tree.js";
import { numeric, type Types } from "../types/formation.js";
import { widthOf } from "../types/numbers.js";
import type { BodyBuilder } from "./contexts.js";
import { Arithmetic } from "./operations.js";

export function updateOperator(kind: NodeKind): NumericOperator | null {
    switch (kind) {
        case "PlusAssign": return "Add";
        case "MinusAssign": return "Subtract";
        case "StarAssign": return "Multiply";
        case "SlashAssign": return "Divide";
        case "PercentAssign": return "Remainder";
        case "AmpAssign": return "BitAnd";
        case "PipeAssign": return "BitOr";
        case "XorAssign": return "BitXor";
        case "ShiftLeftAssign": return "ShiftLeft";
        case "ShiftRightAssign": return "ShiftRight";
        default: return null;
    }
}

export function numericOperator(kind: NodeKind): NumericOperator | null {
    switch (kind) {
        case "UnaryPlus": return "Positive";
        case "UnaryMinus": return "Negate";
        case "Complement":
        case "Add":
        case "Subtract":
        case "Multiply":
        case "Divide":
        case "Remainder":
        case "BitOr":
        case "BitXor":
        case "BitAnd":
        case "ShiftLeft":
        case "ShiftRight":
        case "Less":
        case "LessEqual":
        case "Greater":
        case "GreaterEqual": return kind;
        default: return null;
    }
}

export function arithmetic(syntax: Syntax, builder: BodyBuilder, types: mut<Types>, node: NodeId, operator: NumericOperator,
    expected: TypeId | null, checked: boolean, update: boolean, reports: mut<Reports>): Arithmetic | null {
    const first = syntax.child(node, 0);
    const left = builder.action(first);
    if (left === null) return null;
    if (update) {
        const place = builder.action(syntax.ungroup(first));
        if (place?.kind !== "LocalPlace" && place?.kind !== "FieldPlace" && place?.kind !== "ParameterPlace") {
            reports.report(Finding.member("FIELD06", syntax.span(first), null));
            return null;
        }
    }
    const second = syntax.childCount(node) === 2 ? syntax.child(node, 1) : null;
    const right = second === null ? null : builder.action(second);
    if (second !== null && right === null) return null;
    const firstKind = types.kind(left.type);
    const secondKind = right === null ? null : types.kind(right.type);
    let domain = numeric(firstKind);
    if (firstKind === "Never") {
        if (secondKind !== null && !shift(operator)) domain = numeric(secondKind);
        if (domain === null && expected !== null && !comparison(operator)) domain = numeric(types.kind(expected));
    }
    if (domain === null || (integerOnly(operator) && floating(domain))) {
        reports.report(Finding.mismatch("BODY03", syntax.span(first), null, integerOnly(operator) ? "Integer" : "Numeric", firstKind));
        return null;
    }
    const required = shift(operator) ? "UInt32" : domain;
    if (second !== null && secondKind !== null && secondKind !== "Never" && secondKind !== required) {
        reports.report(Finding.mismatch("BODY03", syntax.span(second), syntax.span(first), required, secondKind));
        return null;
    }
    const result = update ? "Void" : comparison(operator) ? "Boolean" : domain;
    return new Arithmetic(update ? "Compound" : "Arithmetic", operator, domain, types.primitive(result), checked);
}
export function checkCount(syntax: Syntax, builder: BodyBuilder, types: Types, facts: mut<ScalarFacts>, site: NodeId,
    action: Arithmetic, reports: mut<Reports>): boolean {
    const count = syntax.child(site, 1);
    const value = facts.query(syntax, builder, types, count, reports);
    if (value === null) return false;
    if (value === "Dynamic" || value === "Fault") return true;
    if (value === true || value === false || value === "Absence" || value.kind !== "Number") {
        throw new Error("Expected a uint32 count");
    }
    const width = widthOf(action.domain);
    if (value.low < width) return true;
    reports.report(Finding.mismatch("NUM04", syntax.span(count), syntax.span(syntax.child(site, 0)), width - 1, value.low));
    return false;
}

import type { ScalarFacts } from "../evaluate/constants.js";
import { floating } from "../model/core.js";
import type { NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { comparison, integerOnly, type NumericOperator, shift } from "../model/operators.js";
import type { mut } from "../platform/core.js";
import type { NodeKind, Syntax } from "../syntax/tree.js";
import { numeric, type Types } from "../types/formation.js";
import { widthOf } from "../types/numbers.js";
import { Arithmetic, type BodyBuilder } from "./operations.js";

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
    expected: TypeId | null, checked: boolean, reports: mut<Reports>): Arithmetic | null {
    const first = syntax.child(node, 0);
    const left = builder.action(first);
    if (left === null) return null;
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
    return new Arithmetic(operator, domain, types.primitive(comparison(operator) ? "Boolean" : domain), checked);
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

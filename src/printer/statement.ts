import type { Reference } from "../tree/expression.js";
import { Assign, Else, End, If, Jump, Label, Line, Return, type Statement } from "../tree/statement.js";
import { expression, operand } from "./code.js";

function label(value: Label): string { return `L${value.number}_${value.part}`; }

export function statement(value: Statement): string {
    if (is<Line>(value)) return `#line ${value.line} "${value.path}"`;
    if (is<Assign>(value)) {
        const target: borrow<Reference | null> = value.target;
        return (target === null ? "" : operand(target) + " = ") + expression(value.value) + ";";
    }
    if (is<Return>(value)) {
        const slot = value.slot;
        return slot === null ? "return;" : `return v${slot};`;
    }
    if (is<If>(value)) return `if (${operand(value.test)}) {`;
    if (is<Else>(value)) return "} else {";
    if (is<End>(value)) return "}";
    if (is<Jump>(value)) return `goto ${label(value.target)};`;
    return label(value) + ": ;";
}

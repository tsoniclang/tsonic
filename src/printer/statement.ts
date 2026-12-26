import { Binary, Cast, type Expression, type Reference } from "../tree/expression.js";
import { Storage, StorageEnd, Try, Catch, Guard, Passage, Finalize, Resume, When, Raise, Unreachable, Assign, Else, End, If, Jump, Label, Line, Return, type Statement } from "../tree/statement.js";
import { expression, operand } from "./code.js";

function label(value: Label): string { return `L${value.number}_${value.part}`; }

export function statement(value: Statement, take: boolean): string {
    if (is<Storage>(value)) return "try {";
    if (is<StorageEnd>(value)) {
        let result = "} finally {";
        for (const slot of value.slots) result += ` v${slot}.End();`;
        return result;
    }
    if (is<Try>(value)) return "try {";
    if (is<Catch>(value)) return `} catch (Fault caught${value.slot}) { v${value.slot} = caught${value.slot};`;
    if (is<Raise>(value)) return `throw v${value.slot};`;
    if (is<Guard>(value)) return `long way${value.id} = -1; Fault? pending${value.id} = null; try {`;
    if (is<Passage>(value)) return `way${value.guard} = ${value.edge}; goto finish${value.guard};`;
    if (is<Finalize>(value)) {
        const id = value.id;
        return `} catch (Fault e${id}) { pending${id} = e${id}; } finish${id}: ;`;
    }
    if (is<Resume>(value)) return `if (pending${value.id} != null) throw pending${value.id};`;
    if (is<When>(value)) return `if (way${value.passage.guard} == ${value.passage.edge}) {`;
    if (is<Unreachable>(value)) return "throw new global::System.Diagnostics.UnreachableException();";
    if (is<Line>(value)) return `#line ${value.line} "${value.path}"`;
    if (is<Assign>(value)) {
        const target: borrow<Reference | null> = value.target;
        if (value.install && target !== null) return `${operand(target)}.Set(${expression(value.value)});`;
        if (value.install) return expression(value.value) + ".End();";
        const assign = (target === null ? "" : operand(target) + (value.bind ? " = ref " : " = ")) + expression(value.value) + ";";
        const rhs: borrow<Expression> = value.value;
        if (is<Binary>(rhs) && rhs.exact) return guarded(assign, "Overflow");
        if (is<Cast>(rhs) && rhs.exact) return guarded(assign, rhs.truncating ? "ConversionRange" : "Overflow");
        return assign;
    }
    if (is<Return>(value)) {
        const slot = value.slot;
        if (slot === null) return "return;";
        return take ? `return v${slot}.Take();` : `return v${slot};`;
    }
    if (is<If>(value)) return `if (${operand(value.test)}) {`;
    if (is<Else>(value)) return "} else {";
    if (is<End>(value)) return "}";
    if (is<Jump>(value)) return `goto ${label(value.target)};`;
    return label(value) + ": ;";
}

function guarded(assign: string, fault: string): string {
    return `try { ${assign} } catch (global::System.OverflowException) { throw new Fault(Messages.${fault}); }`;
}

import { quoted } from "./words.js";
import { Allocate, Failure, NumericCall, Cast, DefaultValue, Binary, type Expression, Invoke, Literal, Negated, type Operand, Reference } from "../tree/expression.js";
import { numberText } from "./numbers.js";

export function operand(value: Operand): string {
    if (!is<Reference>(value)) return numberText(value);
    let name = `v${value.slot}`;
    if (value.through) name += ".Data";
    for (const index of value.fields) name += `.f${index}`;
    return value.take ? name + ".Take()" : name;
}

export function expression(value: Expression): string {
    if (is<Allocate>(value)) return `Owner<${value.type.keyword}>.Create()`;
    if (is<Failure>(value)) return `new Fault(${quoted(value.message)})`;
    if (is<NumericCall>(value)) return numericCall(value);
    if (is<Cast>(value)) {
        const name = value.type.keyword;
        const source = operand(value.value);
        let input = value.exact ? "Number.Read(" + source + ")" : source;
        if (value.symbol === "-" && name === "ulong") input = "0UL - " + input;
        else input = value.symbol + input;
        const mode = value.exact ? "checked" : "unchecked";
        return `${mode}((${name})(${input}))`;
    }
    if (is<DefaultValue>(value)) return "default";
    if (is<Reference>(value)) return operand(value);
    if (is<Literal>(value)) return numberText(value);
    if (is<Negated>(value)) return "!" + operand(value.value);
    if (is<Binary>(value)) {
        const first = operand(value.left);
        if (value.operator === "same" || value.operator === "different") {
            const prefix = value.operator === "same" ? "" : "!";
            return `${prefix}${first}.Same(${operand(value.right)})`;
        }
        const left = value.exact ? "Number.Read(" + first + ")" : first;
        const inner = `(${left} ${value.operator} ${operand(value.right)})`;
        const cast = value.cast;
        const mode = value.exact ? "checked" : "unchecked";
        return cast === null ? inner : `${mode}((${cast.keyword})${inner})`;
    }
    if (is<Invoke>(value)) {
        let args: string[] = [];
        for (let i: uint32 = 0; i < value.arguments.count; i += 1) args.add(value.modes[i] + operand(value.arguments[i]));
        return `F${value.method}(${args.join(", ")})`;
    }
    throw new Error("Invalid C# expression");
}

function numericCall(call: NumericCall): string {
    const name = call.method.name;
    const args = operand(call.left) + ", " + operand(call.right);
    const mode = call.method.exact ? "true" : "false";
    if (name === "Pow") {
        const math = call.type.keyword === "float" ? "MathF" : "Math";
        return `global::System.${math}.Pow(${args})`;
    }
    if (name === "Divide" || name === "Remainder") {
        const remainder = name === "Remainder" ? "true" : "false";
        return `Number.Divide(${args}, ${mode}, ${remainder})`;
    }
    return `Number.${name}(${args}, ${mode})`;
}

import type { Type } from "../tree/type.js";
import { quoted } from "./words.js";
import { Aggregate, Allocate, Failure, NumericCall, Cast, DefaultValue, Binary, type Expression, Invoke, Literal, Negated, type Operand, Reference } from "../tree/expression.js";
import { numberText } from "./numbers.js";

export function operand(value: Operand): string {
    if (is<Aggregate>(value)) {
        let items: string[] = [];
        for (let i: uint32 = 0; i < value.items.count; i += 1) items.add(`f${i} = ${operand(value.items[i])}`);
        return `new ${value.type.keyword} { ${items.join(", ")} }`;
    }
    if (!is<Reference>(value)) return numberText(value);
    let name = `v${value.slot}`;
    for (const member of value.fields) {
        name += "." + member.name;
        const position = member.position;
        if (position !== null) name += `${position}`;
    }
    return value.take ? name + ".Take()" : name;
}

export function expression(value: Expression): string {
    if (is<Aggregate>(value)) return operand(value);
    if (is<Allocate>(value)) return `Owner<${value.type.keyword}>.Create()`;
    if (is<Failure>(value)) return `new Fault(${quoted(value.message)})`;
    if (is<NumericCall>(value)) return numericCall(value);
    if (is<Cast>(value)) {
        const name = value.type.keyword;
        const inner = operand(value.value);
        const via = value.via;
        const source = via === "" ? inner : `(${via})(${inner})`;
        if (value.type.small()) {
            const argument = via === "" ? `${value.symbol}(double)(${inner})` : source;
            return rounded(value.type, argument);
        }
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
        if (cast !== null && cast.small()) {
            return rounded(cast, `(double)(${first}) ${value.operator} (double)(${operand(value.right)})`);
        }
        const mode = value.exact ? "checked" : "unchecked";
        return cast === null ? inner : `${mode}((${cast.keyword})${inner})`;
    }
    if (is<Invoke>(value)) {
        let args: string[] = [];
        for (let i: uint32 = 0; i < value.arguments.count; i += 1) args.add(value.modes[i] + operand(value.arguments[i]));
        const call = `F${value.method}(${args.join(", ")})`;
        return value.address ? call + ".Value" : call;
    }
    throw new Error("Invalid C# expression");
}

function numericCall(call: NumericCall): string {
    const name = call.method.name;
    const args = operand(call.left) + ", " + operand(call.right);
    const mode = call.method.exact ? "true" : "false";
    if (name === "Pow") {
        if (call.type.small()) {
            const wide = `(double)(${operand(call.left)}), (double)(${operand(call.right)})`;
            return rounded(call.type, `global::System.Math.Pow(${wide})`);
        }
        const math = call.type.keyword === "float" ? "MathF" : "Math";
        return `global::System.${math}.Pow(${args})`;
    }
    if (name === "Divide" || name === "Remainder") {
        const remainder = name === "Remainder" ? "true" : "false";
        return `Number.Divide(${args}, ${mode}, ${remainder})`;
    }
    return `Number.${name}(${args}, ${mode})`;
}

function rounded(type: Type, input: string): string {
    const name = type.keyword === "BFloat" ? "ToBFloat" : "ToHalf";
    return `SmallFloat.${name}(${input})`;
}

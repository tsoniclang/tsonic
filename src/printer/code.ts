import { DefaultValue, Binary, type Expression, Invoke, Literal, Negated, type Operand, Reference } from "../tree/expression.js";
import { numberText } from "./numbers.js";

export function operand(value: Operand): string {
    if (!is<Reference>(value)) return numberText(value);
    let name = `v${value.slot}`;
    for (const index of value.fields) name += `.f${index}`;
    return name;
}

export function expression(value: Expression): string {
    if (is<DefaultValue>(value)) return "default";
    if (is<Reference>(value)) return operand(value);
    if (is<Literal>(value)) return numberText(value);
    if (is<Negated>(value)) return "!" + operand(value.value);
    if (is<Binary>(value)) {
        const inner = `(${operand(value.left)} ${value.operator} ${operand(value.right)})`;
        const cast = value.cast;
        return cast === null ? inner : `unchecked((${cast.keyword})${inner})`;
    }
    if (is<Invoke>(value)) {
        let args: string[] = [];
        for (const item of value.arguments) args.add(operand(item));
        return `F${value.method}(${args.join(", ")})`;
    }
    throw new Error("Invalid C# expression");
}

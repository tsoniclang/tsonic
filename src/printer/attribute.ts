import type { Literal } from "../tree/expression.js";
import type { Attribute } from "../tree/attribute.js";
import { numberText } from "./numbers.js";
import { quoted } from "./words.js";

function notation(row: Attribute): string {
    if (row.name === "inline") {
        return "[global::System.Runtime.CompilerServices.MethodImpl(global::System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]";
    }
    let inputs: string[] = [];
    for (const argument of row.arguments) {
        const value = argument.value;
        const input = is<string>(value) ? quoted(value) : scalar(value);
        inputs.add(argument.name.isEmpty ? input : "@" + argument.name + " = " + input);
    }
    const name = row.name === "deprecated" ? "System.ObsoleteAttribute" : row.name;
    return `[global::${name}(${inputs.join(", ")})]`;
}

export function attributes(rows: Attribute[], position: uint32 | null): string {
    let result = "";
    for (const row of rows) {
        const index = row.index;
        if (index === null ? position === null : position !== null && position === index) result += notation(row) + " ";
    }
    return result;
}

// Attribute inputs must be C# constants. The integer significand fits in
// a double exactly. Scale by powers of two so even the last subnormal
// division is exact, then convert once to the requested width.
function scalar(value: Literal): string {
    const name = value.type.keyword;
    if (name !== "float" && name !== "double") return numberText(value);
    const single = name === "float";
    const top = single ? value.low : value.high;
    const sign = top >= 2147483648 ? "-" : "";
    const unit: uint32 = single ? 8388608 : 1048576;
    const limit: uint32 = single ? 255 : 2047;
    const bias: uint32 = single ? 150 : 1075;
    const exponent = (top % 2147483648) / unit;
    let fraction = top % unit;
    if (exponent === limit) {
        if (fraction !== 0 || (!single && value.low !== 0)) return name + ".NaN";
        return name + (sign.isEmpty ? ".PositiveInfinity" : ".NegativeInfinity");
    }
    if (exponent !== 0) fraction += unit;
    const bits = single ? `${fraction}UL` : `((${fraction}UL << 32) | ${value.low}UL)`;
    const power: uint32 = exponent === 0 ? 1 : exponent;
    let amount = power < bias ? bias - power : power - bias;
    const operation = power < bias ? " / " : " * ";
    let expression = "(double)" + bits;
    while (amount >= 32) {
        expression += operation + "4294967296D";
        amount -= 32;
    }
    if (amount !== 0) expression += operation + `(1UL << ${amount})`;
    return `(${name})(${sign}${expression})`;
}

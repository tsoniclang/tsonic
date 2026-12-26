import type { Literal } from "../tree/expression.js";

export function numberText(value: Literal): string {
    const name = value.type.keyword;
    if (name === "Binding") return value.high === 0 ? `new Binding(${value.low}U)` : `Binding.Native(${value.low}U)`;
    if (name === "global::System.Half") return `global::System.BitConverter.UInt16BitsToHalf(${value.low})`;
    if (name === "BFloat") return `new BFloat(${value.low})`;
    if (name === "bool") return value.low === 0 ? "false" : "true";
    if (name === "float") return `global::System.BitConverter.UInt32BitsToSingle(${value.low}U)`;
    const bits = `((${value.high}UL << 32) | ${value.low}UL)`;
    if (name === "double") return `global::System.BitConverter.UInt64BitsToDouble(${bits})`;
    return `unchecked((${name})${bits})`;
}

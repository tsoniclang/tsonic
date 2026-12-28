import type { Literal } from "../tree/expression.js";

export function numberText(value: Literal): string {
    const name = value.type.keyword;
    if (name === "Binding") return value.high === 0 ? `new Binding(${value.low}U)` : `Binding.Native(${value.low}U)`;
    if (name === "global::System.Half") return `global::System.BitConverter.UInt16BitsToHalf(${value.low})`;
    if (name === "BFloat") return `new BFloat(${value.low})`;
    if (name === "bool") return value.low === 0 ? "false" : "true";
    if (name === "float") return `global::System.BitConverter.UInt32BitsToSingle(${value.low}U)`;
    if (name === "double") return `global::System.BitConverter.UInt64BitsToDouble(((${value.high}UL << 32) | ${value.low}UL))`;
    const digits = value.digits.isEmpty ? `${value.low}` : value.digits;
    if (name === "int") return digits;
    if (name === "uint") return digits + "U";
    if (name === "long") return digits + "L";
    if (name === "ulong") return digits + "UL";
    return `(${name})(${digits})`;
}

import type { Literal } from "../tree/expression.js";

import type { Symbols } from "./types.js";

export function numberText(value: Literal, symbols: Symbols | null): string {
    const name = value.type.keyword;
    if (value.type.wideInteger()) {
        const bits = value.bits;
        const upper = `((${bits.word0}UL << 32) | ${bits.word1}UL)`;
        const lower = `((${bits.word2}UL << 32) | ${bits.word3}UL)`;
        const raw = `(((global::System.UInt128)${upper} << 64) | ${lower})`;
        return name === "global::System.Int128" ? `unchecked((global::System.Int128)${raw})` : raw;
    }
    if (name === "global::Tsonic.Runtime.Binding") {
        const binding = symbols === null ? name : symbols.support("Binding");
        return value.bits.word2 === 0
            ? `new ${binding}(${value.bits.word3}U)`
            : `${binding}.Native(${value.bits.word3}U)`;
    }
    if (name === "global::System.Half") {
        return `global::System.BitConverter.UInt16BitsToHalf(${value.bits.word3})`;
    }
    if (name === "global::Tsonic.Runtime.BFloat") {
        return `new ${symbols === null ? name : symbols.support("BFloat")}(${value.bits.word3})`;
    }
    if (name === "bool") {
        return value.bits.word3 === 0 ? "false" : "true";
    }
    if (name === "float") {
        return `global::System.BitConverter.UInt32BitsToSingle(${value.bits.word3}U)`;
    }
    if (name === "double") {
        return `global::System.BitConverter.UInt64BitsToDouble(((${value.bits.word2}UL << 32) | ${value.bits.word3}UL))`;
    }
    const digits = value.digits.isEmpty() ? `${value.bits.word3}` : value.digits;
    if (name === "int") {
        return digits;
    }
    if (name === "uint") {
        return digits + "U";
    }
    if (name === "long") {
        return digits + "L";
    }
    if (name === "ulong") {
        return digits + "UL";
    }
    return `(${name})(${digits})`;
}

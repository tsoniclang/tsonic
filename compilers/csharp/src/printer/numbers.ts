import { binaryDigits } from "../platform/format.js";
import { functionKey } from "../tree/callable.js";
import type { Literal } from "../tree/expression.js";
import { runeName } from "../tree/type.js";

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
    if (value.type.callable) {
        if (symbols === null) {
            throw new Error("A function constant without the names of the program");
        }
        return symbols.functionValue(functionKey(value.bits.word3, value.bits.word2 !== 0, name));
    }
    if (name === "global::System.Half") {
        return `global::System.BitConverter.UInt16BitsToHalf(${value.bits.word3})`;
    }
    if (value.type.brain()) {
        return `new ${symbols === null ? name : symbols.support("BFloat")}(${value.bits.word3})`;
    }
    if (name === "bool") {
        return value.bits.word3 === 0 ? "false" : "true";
    }
    if (name === "float" || name === "double") {
        const single = name === "float";
        const bits = value.bits;
        const top = single ? bits.word3 : bits.word2;
        const mask: uint32 = single ? 0x7f80_0000 : 0x7ff0_0000;
        if ((top & mask) !== mask) {
            const negativeZero = top === 0x8000_0000 && (single || bits.word3 === 0);
            const text = negativeZero ? "-0" : binaryDigits(bits.word2, bits.word3, single);
            if (single) {
                return text + "f";
            }
            return text.contains(".") || text.contains("e") ? text : text + ".0";
        }
        // Attribute arguments must be constant expressions in the CLR metadata.
        if (symbols === null) {
            if ((top & 0x7fff_ffff) !== mask || (!single && bits.word3 !== 0)) {
                return name + ".NaN";
            }
            return name + (top >= 0x8000_0000 ? ".NegativeInfinity" : ".PositiveInfinity");
        }
        if (single) {
            return `global::System.BitConverter.UInt32BitsToSingle(${bits.word3}U)`;
        }
        return `global::System.BitConverter.UInt64BitsToDouble(((${bits.word2}UL << 32) | ${bits.word3}UL))`;
    }
    if (name === runeName) {
        return `new ${name}(${value.bits.word3}U)`;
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

export function initializer(value: Literal, symbols: Symbols, destination: string): string {
    if (
        destination === value.type.keyword &&
        (destination === "byte" || destination === "sbyte" || destination === "ushort" || destination === "short")
    ) {
        return value.digits.isEmpty() ? `${value.bits.word3}` : value.digits;
    }
    return numberText(value, symbols);
}

import type { uint32 } from "@platform/core";
import { findUnits } from "@platform/strings";
import { character } from "./words.js";
import { binaryDigits, concat, decimal, integerDigits } from "../platform/format.js";
import type { Literal } from "../tree/literal.js";

function bytes(word: uint32): string {
    const upper = concat(decimal(word >> 24), concat(", ", decimal((word >> 16) % 256)));
    const lower = concat(decimal((word >> 8) % 256), concat(", ", decimal(word % 256)));
    return concat(upper, concat(", ", lower));
}

function wide(value: Literal): string {
    const bits = value.bits;
    const high = concat(bytes(bits.word0), concat(", ", bytes(bits.word1)));
    const low = concat(bytes(bits.word2), concat(", ", bytes(bits.word3)));
    const data = concat(high, concat(", ", low));
    return concat(value.type.name, concat("::from_be_bytes([", concat(data, "])")));
}

export function inferredInteger(value: Literal): string | null {
    const name = value.type.name;
    if (name === "u32" || (name === "i32" && value.bits.word3 < 0x8000_0000)) {
        return decimal(value.bits.word3);
    }
    return null;
}

// Reinterpret the exact bits of constants, including negative zero and NaN.
export function numberText(value: Literal, grouped: boolean): string {
    const name = value.type.name;
    if (name === "char") {
        return character(value.bits.word3);
    }
    if (name === "bool") {
        return value.bits.word3 === 0 ? "false" : "true";
    }
    if (name === "f64" || name === "f32") {
        const bits = value.bits;
        const single = name === "f32";
        const top = single ? bits.word3 : bits.word2;
        const mask: uint32 = single ? 0x7f80_0000 : 0x7ff0_0000;
        if ((top & mask) === mask) {
            const raw = single ? decimal(bits.word3) : integerDigits(bits.word2, bits.word3, false);
            return concat(concat(name, "::from_bits("), concat(raw, ")"));
        }
        const negativeZero = top === 0x8000_0000 && (single || bits.word3 === 0);
        const digits = negativeZero ? "-0" : binaryDigits(bits.word2, bits.word3, single);
        if (grouped || single) {
            const typed = concat(digits, name);
            return grouped && top >= 0x8000_0000 ? concat(concat("(", typed), ")") : typed;
        }
        return findUnits(digits, ".", 0) === null && findUnits(digits, "e", 0) === null ? concat(digits, ".0") : digits;
    }
    if (name === "tsonic_runtime::F16" || name === "tsonic_runtime::BF16") {
        return concat(concat(name, "::from_bits("), concat(decimal(value.bits.word3), ")"));
    }
    if (name === "u128" || name === "i128") {
        return wide(value);
    }
    if (name === "u64" || name === "i64") {
        const digits = integerDigits(value.bits.word2, value.bits.word3, name === "i64");
        const literal = concat(digits, name);
        return grouped && name === "i64" && value.bits.word2 >= 0x8000_0000
            ? concat(concat("(", literal), ")")
            : literal;
    }
    const bits =
        name === "i8" || name === "u8"
            ? value.bits.word3 % 256
            : name === "i16" || name === "u16"
              ? value.bits.word3 % 65536
              : value.bits.word3;
    if (name === "i8" && bits >= 128) {
        return concat(concat(grouped ? "(-" : "-", decimal(256 - bits)), grouped ? "i8)" : "i8");
    }
    if (name === "i16" && bits >= 32768) {
        return concat(concat(grouped ? "(-" : "-", decimal(65536 - bits)), grouped ? "i16)" : "i16");
    }
    if (name === "i32" && bits >= 0x8000_0000) {
        return concat(concat(grouped ? "(-" : "-", decimal(0xffff_ffff - bits + 1)), grouped ? "i32)" : "i32");
    }
    return concat(decimal(bits), name);
}

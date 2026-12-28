import { character } from "./words.js";
import { concat, decimal, integerDigits } from "../platform/format.js";
import type { Literal } from "../tree/literal.js";

// Reinterpret the exact bits of constants, including negative zero and NaN.
export function numberText(value: Literal, grouped: boolean): string {
    const name = value.type.name;
    if (name === "char") return character(value.low);
    if (name === "bool") return value.low === 0 ? "false" : "true";
    if (name === "f64") return concat(concat("f64::from_bits(", integerDigits(value.high, value.low, false)), ")");
    if (name === "f32" || name === "tsonic_runtime::F16" || name === "tsonic_runtime::BF16") {
        return concat(concat(name, "::from_bits("), concat(decimal(value.low), ")"));
    }
    if (name === "u64" || name === "i64") {
        const digits = integerDigits(value.high, value.low, name === "i64");
        const literal = concat(digits, name);
        return grouped && name === "i64" && value.high >= 0x8000_0000 ? concat(concat("(", literal), ")") : literal;
    }
    const bits = name === "i8" || name === "u8" ? value.low % 256
        : name === "i16" || name === "u16" ? value.low % 65536 : value.low;
    if (name === "i8" && bits >= 128) return concat(concat(grouped ? "(-" : "-", decimal(256 - bits)), grouped ? "i8)" : "i8");
    if (name === "i16" && bits >= 32768) return concat(concat(grouped ? "(-" : "-", decimal(65536 - bits)), grouped ? "i16)" : "i16");
    if (name === "i32" && bits >= 0x8000_0000) return concat(concat(grouped ? "(-" : "-", decimal(0xffff_ffff - bits + 1)), grouped ? "i32)" : "i32");
    return concat(decimal(bits), name);
}

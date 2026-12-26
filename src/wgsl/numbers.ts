import { concat, decimal } from "./tree.js";
import type { Arithmetic, Convert, Unary } from "../core/operations/compute.js";
import { type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import { opPower, opComplement, opNegate, opAdd, opSubtract, opMultiply, opDivide, opRemainder, opBitAnd, opBitOr, opBitXor,
    opShiftLeft, opShiftRight, opShiftRightUnsigned } from "../syntax/tokens/operators.js";
import { Kind, kindInt64, kindUInt64, kindBoolean, kindIndex, kindInt8, kindInt16, kindInt32, kindUInt8, kindUInt16, kindUInt32,
    kindFloat16, kindFloat32, kindVoid } from "../types/domains/domains.js";
import { type Fault, faultConversionRange, faultShiftRange, faultOverflow, faultZeroDivisor, type Relation, relationEqual, relationLess, relationGreater, relationLessEqual, relationGreaterEqual,
    modeChecked } from "../types/domains/operators.js";

function join(a: string, b: string, c: string, d: string, e: string): string {
    return concat(concat(a, b), concat(c, concat(d, e)));
}

export function scalar(kind: Kind): string | null {
    if (kind.same(kindInt64)) return "i64";
    if (kind.same(kindUInt64)) return "u64";
    if (kind.same(kindBoolean)) return "bool";
    if (kind.same(kindInt8) || kind.same(kindInt16) || kind.same(kindInt32)) return "i32";
    if (kind.same(kindUInt8) || kind.same(kindUInt16) || kind.same(kindUInt32) || kind.same(kindIndex)) return "u32";
    if (kind.same(kindFloat16)) return "f16";
    if (kind.same(kindFloat32)) return "f32";
    if (kind.same(kindVoid)) return "";
    return null;
}

export function bits(kind: Kind): uint32 {
    if (kind.same(kindInt64) || kind.same(kindUInt64)) return 64;
    if (kind.same(kindUInt8) || kind.same(kindInt8)) return 8;
    if (kind.same(kindUInt16) || kind.same(kindInt16)) return 16;
    return 32;
}

export function narrow(_type: string, width: uint32, value: string): string {
    if (width >= 32) return value;
    const shift = 32 - width;
    const left = join("(((", value, ") << ", decimal(shift), "u)");
    return join(left, " >> ", decimal(shift), "u", ")");
}

export function pair(type: string, high: string, low: string): string {
    const upper = concat("(u64(", concat(high, ") << 32u)"));
    return join(type, "(", upper, " | u64(", concat(low, "))"));
}

function unsigned(type: string): boolean { return type === "u32" || type === "u64"; }

function minimum(width: uint32): string {
    if (width === 64) return "i64(u64(1u) << 63u)";
    if (width === 32) return "bitcast<i32>(2147483648u)";
    return width === 16 ? "-32768i" : "-128i";
}

export function decode(type: string, word: string): string {
    if (type === "bool") return concat("(", concat(word, " != 0u)"));
    if (type === "u32") return word;
    if (type === "f16") return concat("f16(unpack2x16float(", concat(word, ").x)"));
    return concat("bitcast<", concat(type, concat(">(", concat(word, ")"))));
}

export function literal(kind: Kind, low: uint32, high: uint32): string | null {
    const type = scalar(kind);
    if (type === null || type === "") return null;
    if (type === "bool") return low === 0 ? "false" : "true";
    if (bits(kind) === 64) return pair(type, concat(decimal(high), "u"), concat(decimal(low), "u"));
    const value = decode(type, concat(decimal(low), "u"));
    return narrow(type, bits(kind), value);
}

export function relation(test: Relation): string {
    if (test.same(relationEqual)) return "==";
    if (test.same(relationLess)) return "<";
    if (test.same(relationLessEqual)) return "<=";
    if (test.same(relationGreater)) return ">";
    if (test.same(relationGreaterEqual)) return ">=";
    return "!=";
}

export class Calculation implements ImplicitlyCopyable {
    readonly value: string;
    readonly invalid: string;
    readonly fault: Fault | null;
    overflow: string;
    constructor(value: string, invalid: string, fault: Fault | null) {
        this.overflow = "";
        this.value = value;
        this.invalid = invalid;
        this.fault = fault;
    }
}

function symbol(row: Arithmetic): string | null {
    const op = row.operator;
    if (op.same(opAdd)) return "+";
    if (op.same(opSubtract)) return "-";
    if (op.same(opMultiply)) return "*";
    if (op.same(opDivide)) return "/";
    if (op.same(opRemainder)) return "%";
    if (op.same(opBitAnd)) return "&";
    if (op.same(opBitOr)) return "|";
    if (op.same(opBitXor)) return "^";
    if (op.same(opShiftLeft)) return "<<";
    if (op.same(opShiftRight) || op.same(opShiftRightUnsigned)) return ">>";
    return null;
}

function overflow(op: string, type: string, a: string, b: string, value: string): string {
    if (unsigned(type)) {
        if (op === "+") return concat(value, concat(" < ", a));
        if (op === "-") return concat(a, concat(" < ", b));
        const maximum = type === "u64" ? "(~u64(0))" : "4294967295u";
        const limit = concat(maximum, concat(" / ", b));
        return concat(b, concat(" != 0 && ", concat(a, concat(" > ", limit))));
    }
    if (op === "+" || op === "-") {
        const left = concat(a, concat(" ^ ", op === "+" ? value : b));
        const right = concat(op === "+" ? b : a, concat(" ^ ", value));
        return join("((", left, ") & (", right, ")) < 0");
    }
    const min = minimum(type === "i64" ? 64 : 32);
    const special = join(b, " == -1 && ", a, " == ", min);
    const quotient = concat(value, concat(" / ", b));
    const other = join(b, " != 0 && ", quotient, " != ", a);
    return join("(", special, ") || (", other, ")");
}

export function arithmetic(row: Arithmetic, kind: Kind, a: string, b: string): Calculation | null {
    const type = scalar(kind);
    if (type === null) return null;
    if ((type === "f32" || type === "f16") && row.operator.same(opPower)) {
        return new Calculation(concat("pow(", concat(a, concat(", ", concat(b, ")")))), "", null);
    }
    const op = symbol(row);
    if (op === null) return null;
    const width = bits(kind);
    const exact = row.policy.same(modeChecked);
    const expr = join("(", a, concat(" ", op), concat(" ", b), ")");
    if (type === "f32" || type === "f16") return new Calculation(expr, "", null);
    let result = narrow(type, width, expr);
    if (op === "/" || op === "%") {
        let division = new Calculation(result, concat(b, " == 0"), faultZeroDivisor);
        if (!unsigned(type) && exact && op === "/") {
            division.overflow = join(a, " == ", minimum(width), " && ", concat(b, " == -1"));
        }
        return division;
    }
    if (op === "<<" || op === ">>") {
        if (row.operator.same(opShiftRightUnsigned) && !unsigned(type)) {
            const cast = width === 64 ? "u64(" : "u32(";
            let masked = concat(cast, concat(a, ")"));
            if (width < 32) masked = join("(", masked, " & ", width === 16 ? "65535u" : "255u", ")");
            result = narrow(type, width, join(type, "(", masked, " >> ", concat(b, ")")));
        }
        const limit = concat(b, concat(" >= ", concat(decimal(width), "u")));
        let shift = new Calculation(result, limit, faultShiftRange);
        if (exact && op === "<<") shift.overflow = join("(", result, " >> ", b, concat(") != ", a));
        return shift;
    }
    if (!exact || (op !== "+" && op !== "-" && op !== "*")) return new Calculation(result, "", null);
    const bad = width >= 32 ? overflow(op, type, a, b, expr) : concat(concat(result, " != "), expr);
    return new Calculation(result, bad, faultOverflow);
}

function outsideFloat(value: string, unsigned: boolean, width: uint32): string {
    const low = unsigned ? "0.0f" : width === 8 ? "-128.0f" : width === 16 ? "-32768.0f" : width === 32 ? "-2147483648.0f" : "-9223372036854775808.0f";
    const high = unsigned ? (width === 8 ? "256.0f" : width === 16 ? "65536.0f" : width === 32 ? "4294967296.0f" : "18446744073709551616.0f")
        : width === 8 ? "128.0f" : width === 16 ? "32768.0f" : width === 32 ? "2147483648.0f" : "9223372036854775808.0f";
    const special = concat("bitcast<u32>(f32(", concat(value, ")) & 0x7f800000u) == 0x7f800000u"));
    const whole = concat("trunc(f32(", concat(value, "))"));
    const lower = concat(whole, concat(" >= ", low));
    const upper = concat(whole, concat(" < ", high));
    const finite = concat(lower, concat(" && ", upper));
    return concat("(", concat(special, concat(" || !(", concat(finite, ")"))));
}

export function conversion(row: Convert, kind: Kind, value: string): Calculation | null {
    const type = scalar(kind);
    if (type === null) return null;
    const width = bits(kind);
    const expression = narrow(type, width, concat(type, concat("(", concat(value, ")"))));
    if (!row.fails) return new Calculation(expression, "", null);
    if (row.from.label === "Float32" || row.from.label === "Float16") {
        const invalid = outsideFloat(value, unsigned(type), width);
        return new Calculation(expression, invalid, faultConversionRange);
    }
    const source = scalar(new Kind(row.from));
    if (source === null) return null;
    const back = concat(source, concat("(", concat(expression, ")")));
    let invalid = concat(back, concat(" != ", value));
    if (unsigned(source) && !unsigned(type)) invalid = concat(invalid, concat(" || ", concat(expression, " < 0")));
    if (!unsigned(source) && unsigned(type)) invalid = concat(invalid, concat(" || ", concat(value, " < 0")));
    return new Calculation(expression, invalid, faultConversionRange);
}

export function unary(row: Unary, kind: Kind, value: string): Calculation | null {
    const name = scalar(kind);
    if (name === null) return null;
    const width = bits(kind);
    const sign = row.operator.same(opComplement) ? "~" : row.operator.same(opNegate) ? (unsigned(name) ? "0 - " : "-") : "";
    const expression = narrow(name, width, concat(sign, concat("(", concat(value, ")"))));
    if (!row.fails) return new Calculation(expression, "", null);
    const min = minimum(width);
    return new Calculation(expression, concat(value, unsigned(name) ? " != 0" : concat(" == ", min)), faultOverflow);
}

// Each multiplication is checked at the source width. The final bit needs no square.
function product(type: string, width: uint32, square: boolean, exact: boolean): string {
    const left = square ? "base" : "acc";
    const factor = "base";
    const wide = concat("(", concat(left, concat(" * ", concat(factor, ")"))));
    const value = narrow(type, width, wide);
    const assign = concat(left, concat(" = ", concat(value, ";")));
    if (!exact) return assign;
    const bad = width >= 32 ? overflow("*", type, left, factor, wide) : concat(value, concat(" != ", wide));
    return concat("if (", concat(bad, concat(") { failed = true; break; } ", assign)));
}

export function power(row: Arithmetic, kind: Kind, a: string, b: string): string | null {
    const type = scalar(kind);
    if (type === null || type === "f32" || type === "f16") return null;
    const width = bits(kind);
    const exact = row.policy.same(modeChecked);
    let text = join("{ var base = ", a, "; var exponent = ", b, "; ");
    text = concat(text, concat("var acc = ", concat(type, "(1); var failed = false;")));
    text = concat(text, "loop { if (exponent == 0u) { break; } if ((exponent & 1u) == 1u) { ");
    text = concat(text, product(type, width, false, exact));
    text = concat(text, " } exponent = exponent >> 1u; if (exponent == 0u) { break; } ");
    return concat(text, concat(product(type, width, true, exact), " }"));
}

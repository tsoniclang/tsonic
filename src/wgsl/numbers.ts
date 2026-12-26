import { concat, decimal } from "./tree.js";
import type { Arithmetic, Convert, Unary } from "../core/operations/compute.js";
import { type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import { opPower, opComplement, opNegate, opAdd, opSubtract, opMultiply, opDivide, opRemainder, opBitAnd, opBitOr, opBitXor,
    opShiftLeft, opShiftRight, opShiftRightUnsigned } from "../syntax/tokens/operators.js";
import { type Kind, kindBoolean, kindIndex, kindInt8, kindInt16, kindInt32, kindUInt8, kindUInt16, kindUInt32,
    kindFloat16, kindFloat32, kindVoid } from "../types/domains/domains.js";
import { type Relation, relationEqual, relationLess, relationGreater, relationLessEqual, relationGreaterEqual,
    modeChecked } from "../types/domains/operators.js";

export function scalar(kind: Kind): string | null {
    if (kind.same(kindBoolean)) return "bool";
    if (kind.same(kindInt8) || kind.same(kindInt16) || kind.same(kindInt32)) return "i32";
    if (kind.same(kindUInt8) || kind.same(kindUInt16) || kind.same(kindUInt32) || kind.same(kindIndex)) return "u32";
    if (kind.same(kindFloat16)) return "f16";
    if (kind.same(kindFloat32)) return "f32";
    if (kind.same(kindVoid)) return "";
    return null;
}

export function bits(kind: Kind): uint32 {
    if (kind.same(kindUInt8) || kind.same(kindInt8)) return 8;
    if (kind.same(kindUInt16) || kind.same(kindInt16)) return 16;
    return 32;
}

export function narrow(_type: string, width: uint32, value: string): string {
    if (width === 32) return value;
    const shift = 32 - width;
    return concat(concat(concat(concat(concat(concat("(((", value), ") << "), decimal(shift)), "u) >> "), decimal(shift)), "u)");
}

export function decode(type: string, word: string): string {
    if (type === "bool") return concat("(", concat(word, " != 0u)"));
    if (type === "u32") return word;
    if (type === "f16") return concat("f16(unpack2x16float(", concat(word, ").x)"));
    return concat("bitcast<", concat(type, concat(">(", concat(word, ")"))));
}

export function literal(kind: Kind, low: uint32): string | null {
    const type = scalar(kind);
    if (type === null || type === "") return null;
    if (type === "bool") return low === 0 ? "false" : "true";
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
    readonly fault: string;
    constructor(value: string, invalid: string, fault: string) {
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
    if (type === "u32") {
        if (op === "+") return concat(concat(value, " < "), a);
        if (op === "-") return concat(concat(a, " < "), b);
        return concat(concat(concat(concat(b, " != 0u && "), a), " > 4294967295u / "), b);
    }
    if (op === "+") return concat(concat(concat(concat(concat(concat(concat(concat("((", a), " ^ "), value), ") & ("), b), " ^ "), value), ")) < 0i");
    if (op === "-") return concat(concat(concat(concat(concat(concat(concat(concat("((", a), " ^ "), b), ") & ("), a), " ^ "), value), ")) < 0i");
    return concat(concat(concat(concat(concat(concat(concat(concat(concat(concat(concat(concat("(", b), " == -1i && "), a), " == bitcast<i32>(2147483648u)) || ("), b), " != 0i && "), value), " / "), b), " != "), a), ")");
}

export function arithmetic(row: Arithmetic, kind: Kind, a: string, b: string): Calculation | null {
    const type = scalar(kind);
    if (type === null) return null;
    if ((type === "f32" || type === "f16") && row.operator.same(opPower)) {
        return new Calculation(concat("pow(", concat(a, concat(", ", concat(b, ")")))), "", "");
    }
    const op = symbol(row);
    if (op === null) return null;
    const width = bits(kind);
    const exact = row.policy.same(modeChecked);
    const expr = concat(concat(concat(concat(concat(concat("(", a), " "), op), " "), b), ")");
    if (type === "f32" || type === "f16") return new Calculation(expr, "", "");
    let result = narrow(type, width, expr);
    if (op === "/" || op === "%") {
        if (type === "i32" && exact && op === "/") {
            const min = width === 32 ? "bitcast<i32>(2147483648u)" : width === 16 ? "-32768i" : "-128i";
            return new Calculation(result, concat(concat(concat(concat(concat(concat(concat(b, " == 0i || ("), a), " == "), min), " && "), b), " == -1i)"), "division");
        }
        return new Calculation(result, concat(concat(concat(b, " == "), type), "(0)"), "division");
    }
    if (op === "<<" || op === ">>") {
        if (row.operator.same(opShiftRightUnsigned) && type === "i32") {
            const masked = width === 32 ? concat(concat("u32(", a), ")") : concat(concat(concat(concat("(u32(", a), ") & "), width === 16 ? "65535u" : "255u"), ")");
            result = narrow(type, width, concat(concat(concat(concat("i32(", masked), " >> "), b), ")"));
        }
        const check = exact && op === "<<" ? concat(concat(concat(concat(concat(concat(" || ((", result), " >> "), b), ") != "), a), ")") : "";
        return new Calculation(result, concat(concat(concat(concat(b, " >= "), decimal(width)), "u"), check), "shift");
    }
    if (!exact || (op !== "+" && op !== "-" && op !== "*")) return new Calculation(result, "", "");
    const bad = width === 32 ? overflow(op, type, a, b, expr) : concat(concat(result, " != "), expr);
    return new Calculation(result, bad, "overflow");
}

function outsideFloat(value: string, unsigned: boolean, width: uint32): string {
    const low = unsigned ? "0.0f" : width === 8 ? "-128.0f" : width === 16 ? "-32768.0f" : "-2147483648.0f";
    const high = unsigned ? (width === 8 ? "256.0f" : width === 16 ? "65536.0f" : "4294967296.0f")
        : width === 8 ? "128.0f" : width === 16 ? "32768.0f" : "2147483648.0f";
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
    if (!row.fails) return new Calculation(expression, "", "");
    if (row.from.label === "Float32" || row.from.label === "Float16") {
        const invalid = outsideFloat(value, type === "u32", width);
        return new Calculation(expression, invalid, "conversion");
    }
    const unsigned = row.from.label === "UInt8" || row.from.label === "UInt16" || row.from.label === "UInt32";
    const back = concat(unsigned ? "u32(" : "i32(", concat(expression, ")"));
    let invalid = concat(back, concat(" != ", value));
    if (unsigned && type === "i32") invalid = concat(invalid, concat(" || ", concat(expression, " < 0i")));
    if (!unsigned && type === "u32") invalid = concat(invalid, concat(" || ", concat(value, " < 0i")));
    return new Calculation(expression, invalid, "conversion");
}

export function unary(row: Unary, kind: Kind, value: string): Calculation | null {
    const name = scalar(kind);
    if (name === null) return null;
    const width = bits(kind);
    const sign = row.operator.same(opComplement) ? "~" : row.operator.same(opNegate) ? (name === "u32" ? "0u - " : "-") : "";
    const expression = narrow(name, width, concat(sign, concat("(", concat(value, ")"))));
    if (!row.fails) return new Calculation(expression, "", "");
    const min = width === 32 ? "bitcast<i32>(2147483648u)" : width === 16 ? "-32768i" : "-128i";
    return new Calculation(expression, concat(value, name === "u32" ? " != 0u" : concat(" == ", min)), "overflow");
}

// Each multiplication is checked at the source width. The final bit needs no square.
function product(type: string, width: uint32, square: boolean, exact: boolean): string {
    const left = square ? "base" : "acc";
    const factor = "base";
    const wide = concat("(", concat(left, concat(" * ", concat(factor, ")"))));
    const value = narrow(type, width, wide);
    const assign = concat(left, concat(" = ", concat(value, ";")));
    if (!exact) return assign;
    const bad = width === 32 ? overflow("*", type, left, factor, wide) : concat(value, concat(" != ", wide));
    return concat("if (", concat(bad, concat(") { failed = true; break; } ", assign)));
}

export function power(row: Arithmetic, kind: Kind, a: string, b: string): string | null {
    const type = scalar(kind);
    if (type === null || type === "f32" || type === "f16") return null;
    const width = bits(kind);
    const exact = row.policy.same(modeChecked);
    let text = concat("{ var base = ", concat(a, concat("; var exponent = ", concat(b, "; "))));
    text = concat(text, concat("var acc = ", concat(type, "(1); var failed = false;")));
    text = concat(text, "loop { if (exponent == 0u) { break; } if ((exponent & 1u) == 1u) { ");
    text = concat(text, product(type, width, false, exact));
    text = concat(text, " } exponent = exponent >> 1u; if (exponent == 0u) { break; } ");
    return concat(text, concat(product(type, width, true, exact), " }"));
}

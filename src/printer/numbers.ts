import { concat, decimal, integerDigits } from "../platform/format.js";
import type { Literal } from "../tree/literal.js";

// Reinterpret the exact bits of constants, including negative zero and NaN.
export function numberText(value: Literal): string {
    const name = value.type.name;
    if (name === "bool") return value.low === 0 ? "false" : "true";
    if (name === "f64") return concat(concat("f64::from_bits(", integerDigits(value.high, value.low, false)), ")");
    if (name === "f32" || name === "tsonic_runtime::F16" || name === "tsonic_runtime::BF16") {
        return concat(concat(name, "::from_bits("), concat(decimal(value.low), ")"));
    }
    const digits = name === "u64" || name === "i64" ? integerDigits(value.high, value.low, false) : decimal(value.low);
    return concat(concat("(", digits), concat("u64 as ", concat(name, ")")));
}

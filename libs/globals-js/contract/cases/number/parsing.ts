import { isFinite, isNaN, parseInt, parseFloat } from "js:number";
import { console } from "js:console";

export function main(): void {
    if (parseInt("") !== null) throw new Error("empty prefix");
    if ((parseInt("254") ?? 0) !== 254 || (parseInt("z", 36) ?? 0) !== 35) throw new Error("radix");
    if (parseInt("0x") !== null || parseInt("-", 2) !== null) throw new Error("no digits");
    if ((parseInt("-0") ?? 1) !== 0 || (parseInt("-0", 16) ?? 1) !== 0) throw new Error("negative zero");
    if ((parseFloat(" .5e+7x") ?? 0.0) !== 5000000.0 || (parseFloat("1.e-") ?? 0.0) !== 1.0) throw new Error("decimal prefix");
    if (parseFloat(".e1") !== null || parseFloat("-") !== null) throw new Error("missing mantissa");
    if (1.0 / (parseFloat("-0") ?? 1.0) >= 0.0) throw new Error("negative zero lost");
    const infinity = parseFloat("-Infinity");
    if (infinity === null || isFinite(infinity) || isNaN(infinity) || infinity > 0.0) throw new Error("infinity");
    if (!isNaN(infinity - infinity)) throw new Error("nan");
    console.log("number ok");
}

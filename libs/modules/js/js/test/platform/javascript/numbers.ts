import { startsWith } from "common:text";
import { console } from "js:console";
import { parseInt, parseFloat, isFinite, isNaN } from "js:number";

export function main(): void {
    if ((parseInt(" -0x1f rest") ?? 0) !== -31 || (parseInt("11", 2) ?? 0) !== 3) {
        throw new Error("parseInt");
    }
    if ((parseInt("\uFEFF\u2028 42") ?? 0) !== 42) {
        throw new Error("leading whitespace");
    }
    if (parseInt("\u008542") !== null) {
        throw new Error("NEL");
    }
    let overflow = false;
    try {
        parseInt("8000000000000000", 16);
    } catch (error) {
        overflow = error.message.startsWith("ERR_OUT_OF_RANGE:");
    }
    if (!overflow) {
        throw new Error("overflow");
    }
    if ((parseFloat(" -1.25e2foo") ?? 0.0) !== -125.0 || parseFloat("") !== null) {
        throw new Error("parseFloat");
    }
    if (parseInt("") !== null || parseInt("\t\uFEFF ") !== null) {
        throw new Error("empty prefix");
    }
    if ((parseInt(" +0XFe") ?? 0) !== 254 || (parseInt("z", 36) ?? 0) !== 35) {
        throw new Error("radix");
    }
    if (parseInt("0x") !== null || parseInt("-", 2) !== null) {
        throw new Error("no digits");
    }
    if ((parseInt("-0") ?? 1) !== 0 || (parseInt("-0x0", 16) ?? 1) !== 0) {
        throw new Error("negative zero");
    }
    const infinity = parseFloat("-Infinity tail");
    if (infinity === null || isFinite(infinity) || isNaN(infinity) || infinity > 0.0) {
        throw new Error("infinity");
    }
    if (!isNaN(infinity - infinity)) {
        throw new Error("nan");
    }
    console.log("number ok");
}

import { bfloat16 } from "lang:numbers";
import { unsafe } from "lang:unsafe";
import { count, flip, half, named, positive, total, wide } from "acme.numbers";
import { repeat } from "acme";
import { joined, shout, whole } from "acme.text";
import { atof, atol } from "std.collections.string";
import { b16decode, b64decode } from "std.base64";
import { exp } from "std.math";

function same(name: string, found: string, wanted: string): void {
    if (found !== wanted) throw new Error(`${name}: ${found} and not ${wanted}`);
}

function failure(work: () => string): string {
    try {
        work();
    } catch (error) {
        return error.message;
    }
    throw new Error("The conversion succeeded unexpectedly");
}

function texts(): void {
    same("repeat", unsafe(() => repeat("ab", 3, ".")), "ababab.");
    const text = `${"a"}b`;
    same("repeat", unsafe(() => repeat(text)), "abab");
    same("fails", failure(() => unsafe(() => repeat("ab", -1))), "negative: -1");
    same("whole", unsafe(() => whole(text)), "ab");
    let loud = "hey";
    unsafe(() => shout(loud));
    same("shout", loud, "hey!");
    same("joined", unsafe(() => joined(["a", "b", loud])), "a-b-hey!");
}

function numbers(): void {
    const values: int32[] = [1, 2, 3];
    same("total", `${unsafe(() => total(values))}`, "6");
    const single: float32 = 5;
    same("half", `${unsafe(() => half(single))} ${unsafe(() => half(3.0))}`, "2.5 1.5");
    same("count", `${unsafe(() => count(4, 5))}`, "9");
    same("wide", unsafe(() => wide(1)), "Int64");
    same("positive", `${unsafe(() => positive(3)) ?? 0} ${unsafe(() => positive(-3)) ?? 0}`, "3 0");
    same("named", unsafe(() => named(4, "ada")), "ada4");
    same("named", unsafe(() => named(null, null)), "nobody0");
    same("flip", `${unsafe(() => flip(true))}`, "false");
    const small: float16 = 0;
    const wideExponent: bfloat16 = 0;
    same("small exponentials", `${unsafe(() => exp(small))} ${unsafe(() => exp(wideExponent))}`, "1 1");
    same("exp", `${unsafe(() => exp(0.0))}`, "1");
}

function standard(): void {
    same("atol", `${atol("-42")} ${atol("ff", 16)} ${atol("9223372036854775807")}`, "-42 255 9223372036854775807");
    failure(() => `${atol("")}`);
    failure(() => `${atol("7", 99)}`);
    same("atof", `${atof("2.25")} ${atof("-1e3")}`, "2.25 -1000");
    failure(() => `${atof("hi")}`);
    same("b16decode", `${b16decode("00FF").len()}`, "2");
    failure(() => `${b16decode("0").len()}`);
    same("b64decode", `${b64decode("AAEC").len()} ${b64decode("").len()}`, "3 0");
    failure(() => `${b64decode("A").len()}`);
    failure(() => `${b64decode("????").len()}`);
}

export function main(): void {
    texts();
    numbers();
    standard();
}

// Compute the checked result in unbounded integers before choosing the expected observation.
const overflow = "The result does not fit the type";

export function* checkedIntegers() {
    for (const signed of [true, false]) {
        for (const width of [8, 16, 32, 64]) {
            const type = (signed ? "int" : "uint") + width;
            const source = `import { add, divide, remainder, power } from "common:checked";
export function safe(a: ${type}, b: ${type}): ${type} { return add(a, b); }
export function strict(a: ${type}, b: ${type}): ${type} { return divide(a, b); }
export function rem(a: ${type}, b: ${type}): ${type} { return remainder(a, b); }
export function exact(a: ${type}, e: uint32): ${type} { return power(a, e); }`;
            const limit = 1n << BigInt(width - (signed ? 1 : 0)),
                low = signed ? -limit : 0n,
                high = limit - 1n;
            const value = n => (width === 64 ? { integer: String(n) } : Number(n));
            const calls = [];
            function expect(call, a, b, answer) {
                const outcome =
                    typeof answer === "string"
                        ? { throws: answer }
                        : answer < low || answer > high
                          ? { throws: overflow }
                          : { gives: value(answer) };
                calls.push({ call, with: [value(a), typeof b === "number" ? b : value(b)], ...outcome });
            }
            expect("safe", high - 1n, 1n, high);
            expect("safe", high, 1n, high + 1n);
            expect("rem", 1n, 0n, "Division by zero");
            if (signed) {
                expect("strict", low, -1n, -low);
                expect("rem", low, -1n, 0n);
                expect("rem", -7n, 3n, -1n);
            }
            const wrap = n => (signed ? BigInt.asIntN(width, n) : BigInt.asUintN(width, n));
            const bases = [
                low,
                low + 1n,
                wrap(-3n),
                wrap(-2n),
                wrap(-1n),
                0n,
                1n,
                2n,
                3n,
                5n,
                7n,
                10n,
                15n,
                high / 2n,
                high - 1n,
                high,
            ];
            for (const a of bases) {
                for (const e of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 15, 16, 21, 31, 32, 33, 62, 63, 64, 65, 66, 127]) {
                    expect("exact", a, e, a ** BigInt(e));
                }
            }
            const last = 4294967295;
            expect("exact", 0n, last, 0n);
            expect("exact", 1n, last, 1n);
            if (signed) {
                expect("exact", -1n, last, -1n);
                expect("exact", -1n, last - 1, 1n);
            }
            expect("exact", 2n, last, overflow);
            yield { name: type + " checked operations", source, calls };
        }
    }
}

import { RegExp, literal } from "common:pattern";
function blank(): int32[3] { return new int32[3](); }
function letter(): RegExp { return /z/; }
function step(a: int32[3], p: RegExp): int32 { return p.test("z") ? 1 + a[0] : 2; }
export function run(skip: int32): int32 {
    let value: int32 = 0;
    for (let i: int32 = 0; i < 4; i += step(comptime(blank()), comptime(letter()))) {
        if (i === skip) continue;
        value += i;
    }
    return value;
}
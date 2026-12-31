import { comptime } from "lang:comptime";
class Unit<Text extends comptime<string>> {}
type PickText<X> = X extends Unit<"é"> ? int32 : int16;
export function run(): int32 {
    const a0: PickText<Unit<"é">> = 1;
    const a: int32 = a0;
    const b0: PickText<Unit<"e\u0301">> = 2;
    const b: int16 = b0;
    return a + int32(b);
}

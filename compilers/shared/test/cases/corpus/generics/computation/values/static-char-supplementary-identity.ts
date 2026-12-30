import { comptime } from "lang:comptime";
class Letter<Ch extends comptime<char>> {}
type PickLetter<X> = X extends Letter<"🌟"> ? int32 : int16;
export function run(): int32 {
    const a0: PickLetter<Letter<"🌟">> = 3;
    const a: int32 = a0;
    const b0: PickLetter<Letter<"😀">> = 2;
    const b: int16 = b0;
    return a + int32(b);
}

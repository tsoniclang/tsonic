import { Add } from "lang:capabilities";
class Box<Item> {}
type Summable<X> = X extends Box<infer T extends Add> ? T : int16;
export function run(): int32 {
    const a0: Summable<Box<int32>> = 2;
    const a: int32 = a0;
    const b0: Summable<Box<boolean>> = 3;
    const b: int16 = b0;
    return a + int32(b);
}

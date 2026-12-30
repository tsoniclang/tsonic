class Box<Item> {}
type Pick<X> = X extends Box<infer T> ? T : X;
export function run(): int32 {
    const a0: Pick<Box<int32>> = 3;
    const a: int32 = a0;
    const b0: Pick<int16> = 4;
    const b: int16 = b0;
    return a + int32(b);
}

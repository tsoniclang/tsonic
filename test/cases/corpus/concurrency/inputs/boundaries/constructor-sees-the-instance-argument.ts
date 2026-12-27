import { B } from "./boundary";
function create<N extends comptime<int32>>(): int32 {
    const b = unsafe(() => new B(N));
    return b.value();
}
export function run(n: int32): int32 {
    return n === 0 ? create<0>() : create<7>();
}
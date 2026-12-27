import { abs } from "./boundary";
export function run(n: int32): int32 {
    if (n === -2147483648) return 0;
    const magnitude = unsafe(() => abs(n));
    return abs(n < 0) ? magnitude : magnitude + 1;
}
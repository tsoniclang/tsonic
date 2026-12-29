import { Add, Subtract, Multiply, Divide, Remainder } from "lang:capabilities";

function calculate<T extends Add & Subtract & Multiply & Divide & Remainder>(x: T, y: T): T {
    return ((x + y) * y - x) / y % x;
}

export function run(): int32 {
    return calculate<int32>(8, 2);
}

import { Add } from "lang:capabilities";
import { comptime } from "lang:comptime";

function twice<T extends Add>(value: T): T {
    return value + value;
}

export function run(): int32 {
    return comptime(twice<int32>(2147483647));
}

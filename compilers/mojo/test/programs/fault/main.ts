import { print } from "./console.js";

function half(value: int32, by: int32): int32 {
    return value / by;
}

export function main(): void {
    print(`first ${half(7, 2)}`);
    print(`second ${half(7, 0)}`);
}

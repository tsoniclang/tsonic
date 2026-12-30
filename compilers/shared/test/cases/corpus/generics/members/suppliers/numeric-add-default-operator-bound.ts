import { Add } from "lang:capabilities";

function twice<T extends Add>(value: T): T {
    return value + value;
}

export function run(): int32 {
    return twice(4);
}

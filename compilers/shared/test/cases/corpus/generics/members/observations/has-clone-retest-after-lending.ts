import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";

function touch<T>(value: mut<T>): void {}

function duplicateAgain<T>(observed: mut<T>): int32 {
    if (has<Clone>(observed)) {
        touch(observed);
        if (has<Clone>(observed)) {
            observed.clone();
            return 1;
        }
    }
    return 0;
}

export function run(): int32 {
    let value: int32 = 3;
    return duplicateAgain(value);
}

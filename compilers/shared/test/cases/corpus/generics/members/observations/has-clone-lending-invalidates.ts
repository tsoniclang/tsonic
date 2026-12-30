import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";

function touch<T>(value: mut<T>): void {}

function bad<T>(observed: mut<T>): boolean {
    if (has<Clone>(observed)) {
        touch(observed);
        observed.clone();
        return true;
    }
    return false;
}

export function run(): int32 {
    return 0;
}

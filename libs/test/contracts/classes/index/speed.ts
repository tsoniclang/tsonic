import { Index } from "common:index";

export function sample(n: uint32): uint32 {
    const row: uint32[3] = [4, 5, 1];
    const at = Index.from<3>(2);
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        sum += at.of(row) * i;
    }
    return sum;
}

export function main(): void {
    const observed = sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}

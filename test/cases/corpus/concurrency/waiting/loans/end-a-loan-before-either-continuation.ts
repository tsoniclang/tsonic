import { later } from "./turn";
function increase(x: mut<int32>): void { x += 1; }
export async function run(flag: boolean): Task<int32> {
    let xs: int32[] = [4];
    { let value: mut<int32> = xs[0]; increase(value); }
    if (flag) { await later(); xs[0] += 1; }
    return xs[0];
}
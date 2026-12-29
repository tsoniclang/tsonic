import { record, notes } from "./boundary";
async function post(n: int32): Task<void> { record(n); }
export function run(left: boolean): int32[] {
    left ? post(1) : post(2);
    record(3);
    return notes();
}

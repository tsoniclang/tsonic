import { later } from "./turn";
import { record, notes } from "./boundary";
async function wait(): Task<void> { record(1); await later(); }
export function run(): int32[] {
    wait();
    record(3);
    return notes();
}
export function events(): int32[] { return notes(); }

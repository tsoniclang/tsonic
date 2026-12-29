import { later } from "./turn";
import { record, notes } from "./boundary";
async function wait(): Task<void> { await later(); }
export async function run(): Task<void> {
    const task = wait();
    record(1);
    await move(task);
    record(2);
}
export function events(): int32[] { return notes(); }

import { later } from "./turn";
import { record, notes } from "./boundary";
async function wait(): Task<void> {
    try {
        record(1);
        await later();
    } finally {
        record(2);
        throw new Error("release failed");
    }
}
export async function run(): Task<void> {
    const task = wait();
    await move(task);
}
export function events(): int32[] { return notes(); }

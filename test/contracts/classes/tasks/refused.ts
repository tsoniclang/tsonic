import { suspend, microtask, idle, background } from "common:tasks";

// Refuse the indicated use. The background owner cannot take a task twice.
async function one(): Task<void> {}
export function main(): void {
    const job = one();
    background(move(job));
    background(move(job));
}

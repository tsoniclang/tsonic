import { later } from "./turn";
import { notes } from "./boundary";
import { attr, native } from "lang:attributes";
attr(native({ runtime: "task.background", thread: "program", executor: "caller",
    requires: "nothing", reenters: false, fails: true }), { task: native({ keeps: true }) });
declare function hand(task: owned<Task<void>>): () => void;
async function wait(): Task<void> { await later(); }
export function run(): void {
    const stop = hand(wait());
    stop();
}
export function events(): int32[] { return notes(); }

import { isMainThread, threadId } from "node:worker_threads";

export function main(): void {
    if (!isMainThread() || threadId() !== 0) throw new Error("main");
}

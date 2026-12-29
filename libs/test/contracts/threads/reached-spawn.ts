import { spawn } from "common:threads";
// JavaScript must refuse the reached handoff at selection.
export function main(): void {
    const thread = spawn<int32>(() => 42);
    if (move(thread).join() !== 42) {
        throw new Error("thread result");
    }
}

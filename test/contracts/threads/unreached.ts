import { spawn, pooled } from "common:threads";

// JavaScript accepts the import and an unreachable body.
function unused(): Task<int32> {
    const thread = spawn<int32>(() => 42);
    const result = move(thread).join();
    return pooled<int32>(() => result);
}

export function main(): void {}

import { scope, spawn, pooled } from "common:threads";

// Refuse the indicated use. Joining consumes the thread owner exactly once.
export function main(): void {
    const child = spawn<uint32>((): uint32 => 1);
    move(child).join();
    move(child).join();
}

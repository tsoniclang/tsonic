import { scope, spawn, pooled } from "common:threads";
import { Atomic } from "common:atomic";
export async function main(): Task<void> {
    const count = new Atomic<uint32>(0);
    scope(group => {
        group.spawn((): void => { count.fetchAdd(1); });
        group.spawn((): void => { count.fetchAdd(1); });
    });
    const child = spawn<uint32>((): uint32 => 40);
    const other = await pooled<uint32>((): uint32 => 1);
    if (count.load() !== 2 || move(child).join() + other !== 41) throw new Error("Job delivery");
}

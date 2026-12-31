import { scope, spawn, pooled, executor, slot } from "common:threads";
import { Atomic } from "common:atomic";

function onWorker(): uint32 {
    const local = slot<uint32>(executor, (): uint32 => 1);
    return local.value;
}

function submit(needsSlot: boolean): void {
    const count = new Atomic<uint32>(0);
    scope(group => {
        let job: () => void = needsSlot
            ? (): void => {
                  count.fetchAdd(onWorker());
              }
            : (): void => {
                  count.fetchAdd(2);
              };
        group.spawn(move(job));
    });
    if (needsSlot ? count.load() !== 1 : count.load() !== 2) {
        throw new Error("Wrong scoped job or executor");
    }
}

export async function main(): Task<void> {
    const count = new Atomic<uint32>(0);
    scope(group => {
        group.spawn((): void => {
            count.fetchAdd(1);
        });
        group.spawn((): void => {
            count.fetchAdd(1);
        });
    });
    const child = spawn<uint32>((): uint32 => 40);
    const parent = slot<uint32>(executor, (): uint32 => 99);
    submit(true);
    submit(false);
    const other = await pooled<uint32>(onWorker);
    if (count.load() !== 2 || move(child).join() + other !== 41) {
        throw new Error("Job delivery");
    }
    if (parent.value !== 99) {
        throw new Error("Worker changed caller's slot");
    }

    const done = spawn((): void => {});
    move(done).join();
    await pooled((): void => {});
    let failed = false;
    try {
        await pooled((): void => {
            throw new Error("Worker failed");
        });
    } catch {
        failed = true;
    }
    if (!failed) {
        throw new Error("Lost void job failure");
    }
}

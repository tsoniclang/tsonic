import { suspend, microtask, idle, background } from "common:tasks";
import { Cell } from "common:cell";
function turn(): Task<void> {
    return suspend((resume: owned<(error: owned<Error | null>) => void>): void => {
        microtask(move((): void => { resume(null); }));
    }, (): void => {});
}
export async function main(): Task<void> {
    const count = new Cell<uint32>(0);
    const work = suspend(
        (resume: owned<(error: owned<Error | null>) => void>): void => { resume(null); },
        (): void => { count.set(count.get() + 1); });
    await move(work);
    if (count.get() !== 1 || idle() < 0) throw new Error("Detach");
    await turn();
}

import { suspend, microtask } from "common:tasks";
import { Rc } from "common:rc";
import { Cell } from "common:cell";
function turn(): Task<void> {
    return suspend(
        (resume: owned<(error: owned<Error | null>) => void>): void => {
            microtask(
                move((): void => {
                    resume(null);
                }),
            );
        },
        (): void => {},
    );
}
export async function main(): Task<void> {
    const count = new Rc<Cell<uint32>>(new Cell<uint32>(0));
    const detached = count.clone();
    const work = suspend(
        (resume: owned<(error: owned<Error | null>) => void>): void => {
            resume(null);
        },
        move((): void => {
            detached.value.set(detached.value.get() + 1);
        }),
    );
    await move(work);
    if (count.value.get() !== 1) {
        throw new Error("Detach");
    }
    await turn();
}

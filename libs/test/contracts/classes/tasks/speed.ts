import { suspend, microtask, background } from "common:tasks";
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
export async function sample(n: uint32): Task<uint32> {
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        await turn();
        sum += i;
    }
    return sum;
}

export async function main(): Task<void> {
    const observed = await sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}

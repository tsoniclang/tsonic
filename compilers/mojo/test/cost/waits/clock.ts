import { attr, native } from "lang:attributes";
import { microtask, suspend } from "common:tasks";
import { delivered as countTurn } from "./clock_turn.mojo";

attr(native({ binds: countTurn, fails: false, reenters: false, thread: "program", requires: "nothing" }));
declare function delivered(): void;

type Resume = (error: owned<Error | null>) => void;

function queue(resume: owned<Resume>): void {
    microtask(
        move((): void => {
            delivered();
            resume(null);
        }),
    );
}

function detach(): void {}

export function tick(): Task<void> {
    return suspend(queue, detach);
}

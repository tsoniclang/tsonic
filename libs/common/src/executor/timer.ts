import { suspend } from "../tasks";
import { timerTicket, timer, cancel } from "./loop";
import type { Action, Deliver } from "./turns";

function detach(id: owned<uint64>): origins<Action, never> {
    return move((): void => {
        cancel(id);
    });
}

// Only the alarm holds a live claim. The outer wait owns cancellation.
export function start(delay: uint32, referenced: boolean): Task<void> {
    const id = timerTicket();
    return suspend(
        move((resume: owned<Deliver>): void => {
            timer(id, delay, referenced, move(resume));
        }),
        detach(id),
        (): boolean => false,
    );
}

// A race owns the same alarm directly until its first result.
export function start(delay: uint32, referenced: boolean, deliver: owned<Deliver>): origins<Action, never> {
    const id = timerTicket();
    const stop = detach(id);
    try {
        timer(id, delay, referenced, move(deliver));
    } catch (error) {
        stop();
        throw move(error);
    }
    return move(stop);
}

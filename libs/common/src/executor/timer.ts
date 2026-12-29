import { suspend } from "../tasks";
import { timerTicket, timer, cancel } from "./loop";
import type { Deliver } from "./turns";

// Only the alarm holds a live claim. The outer wait owns cancellation.
export function start(delay: uint32, referenced: boolean): Task<void> {
    const id = timerTicket();
    return suspend(
        move((resume: owned<Deliver>): void => {
            timer(id, delay, referenced, move(resume));
        }),
        move((): void => {
            cancel(id);
        }),
        (): boolean => false,
    );
}

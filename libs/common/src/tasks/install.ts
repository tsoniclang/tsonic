import { subscribe, cancel } from "../executor/loop";
import type { Action, Poll, Deliver } from "../executor/turns";
import type { Register } from "./subscription";

// The frame owns this stop action. The loop retires the ticket before detach
// or delivery, so a stale stop cannot cancel a later wait on the same owner.
export function install(
    register: owned<Register>,
    detach: owned<Action>,
    question: owned<Poll | null>,
    deliver: owned<Deliver>,
): origins<Action, never> {
    const ticket = subscribe(move(register), move(detach), move(question), move(deliver));
    return move((): void => {
        cancel(ticket);
    });
}

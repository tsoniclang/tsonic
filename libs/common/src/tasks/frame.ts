import { Send } from "lang:capabilities";
import { enter, port, post, reportUncaught, stop, worker } from "../executor/loop";
import type { Action } from "../executor/turns";

type PollRoot = () => boolean | null;
type Rights = { stop: Action; wake: Action & Send };

// Each leaf notifies the same root. A foreign producer belongs to this
// pending poll only. The next poll can instead wait on an owner turn.
function resume(poll: PollRoot): boolean {
    try {
        const complete = poll();
        if (complete === null) {
            worker();
            return false;
        }
        return complete;
    } catch (error) {
        reportUncaught(move(error), true);
        return true;
    }
}

function finish(end: Action): void {
    try {
        end();
    } catch (error) {
        reportUncaught(move(error), true);
    }
}

export function frame(poll: owned<PollRoot>, end: owned<Action>, independent: boolean): origins<Rights, never> {
    const posts = port();
    const ticket = enter(
        move((): boolean => resume(poll)),
        move((): void => finish(end)),
        false,
        independent,
    );
    try {
        const wake: Action & Send = move((): void => {
            post(posts, ticket);
        });
        return {
            stop: move((): void => {
                stop(ticket);
            }),
            wake: move(wake),
        };
    } catch (error) {
        stop(ticket);
        throw move(error);
    }
}

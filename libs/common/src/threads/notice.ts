import { Send } from "lang:capabilities";
import { once } from "lang:ownership";
import { submit } from "platform:threads";
import type { Posted } from "../executor/posts";
import { Wake } from "../executor/drive";
export { Condvar as Gate } from "../mutex";

type Job = once<() => void> & Send;

export function open(): Posted {
    return Wake.posted();
}

// Open the ticket before submission. If submit fails, ending the local
// task withdraws the ticket. The worker only carries its notice.
export function dispatch(run: owned<Job>): Task<void> {
    const { port, ticket, task } = open();
    const job: Job = move((): void => {
        try {
            run();
        } finally {
            port.post(ticket);
        }
    });
    submit(move(job));
    return move(task);
}

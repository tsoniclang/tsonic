import { operators } from "lang:arithmetic";
import { Clone, Send } from "lang:capabilities";
import { once } from "lang:ownership";
import { submit } from "platform:threads";
export { Condvar as Gate } from "../mutex";
import type { Port } from "../executor/posts";
import { posted } from "../executor/broker";

type Job = once<() => void> & Send;
export type Pending = { notice: Notice; task: Task<void> };

export class Notice implements Clone {
    private readonly port: Port;
    private readonly ticket: uint64;

    [operators.clone](this: Notice): Notice {
        return new Notice(this.port.clone(), this.ticket);
    }

    private constructor(port: owned<Port>, ticket: uint64) {
        this.port = move(port);
        this.ticket = ticket;
    }

    static open(): Pending {
        const { port, ticket, task } = posted();
        const notice = new Notice(move(port), ticket);
        return { notice: move(notice), task: move(task) };
    }

    wake(): void {
        this.port.post(this.ticket);
    }
}

// Open the ticket before submission. If submit fails, ending the local
// task withdraws the ticket. The worker only carries its notice.
export function dispatch(run: owned<Job>): Task<void> {
    const { notice, task } = Notice.open();
    const job: Job = move((): void => {
        try {
            run();
        } finally {
            notice.wake();
        }
    });
    submit(move(job));
    return move(task);
}

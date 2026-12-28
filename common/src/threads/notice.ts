import { Copyable } from "lang:capabilities";
import type { Port } from "../executor/posts";
import { posted } from "../executor/broker";

export type Pending = { notice: Notice, task: Task<void> };

export class Notice implements Copyable {
    private readonly port: Port;
    private readonly ticket: uint64;

    private constructor(port: owned<Port>, ticket: uint64) {
        this.port = move(port);
        this.ticket = ticket;
    }

    static open(): Pending {
        const { port, ticket, task } = posted();
        const notice = new Notice(move(port), ticket);
        return { notice: move(notice), task: move(task) };
    }

    wake(): void { this.port.post(this.ticket); }
}

import { Send } from "lang:capabilities";
import { drop } from "lang:classes";
import { print } from "./console.js";

export class Ticket {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }

    @drop end(this: mut<Ticket>): void {
        print(`released ${this.name}`);
    }
}

function give<T extends Send>(ticket: owned<T>): T {
    return move(ticket);
}

export function issue(id: int32): Ticket {
    return give(new Ticket(`ticket with a heap-backed name ${id}`));
}

export function accept(ticket: owned<Ticket>): void {
    print(`received ${ticket.name}`);
}

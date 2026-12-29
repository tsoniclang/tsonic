import { notes, record } from "./boundary";

class Ticket {
    value: int32;
    constructor(value: int32) { this.value = value; record(1); }
    @drop close(this: mut<Ticket>): void { record(7); }
}

function* items(ticket: owned<Ticket>): Sequence<int32> {
    record(4);
    try { yield ticket.value; } finally { record(6); }
}

function* through(stop: owned<boolean>): Sequence<int32> {
    const xs = items(new Ticket(5));
    record(2);
    yield 3;
    if (stop) return;
    yield* move(xs);
}

export function run(stop: boolean, leave: boolean): int32[] {
    for (const n of through(stop)) {
        record(n);
        if (leave) break;
    }
    return notes();
}

import { Map } from "../collections";
import { Copy } from "lang:capabilities";

// The ticket doubles as a stable tie breaker and is never reused.
class Alarm implements Copy {
    readonly due: int64;
    readonly ticket: uint64;

    constructor(due: int64, ticket: uint64) {
        this.due = due;
        this.ticket = ticket;
    }

    before(other: Alarm): boolean {
        return this.due < other.due || (this.due === other.due && this.ticket < other.ticket);
    }
}

export class Deadlines {
    private heap: Alarm[];
    private positions: Map<uint64, uint32>;

    constructor() {
        this.heap = [];
        this.positions = new Map<uint64, uint32>();
    }

    private put(this: mut<Deadlines>, at: uint32, alarm: Alarm): void {
        this.heap[at] = alarm;
        this.positions.set(alarm.ticket, at);
    }

    private place(this: mut<Deadlines>, index: uint32, alarm: Alarm): void {
        let at = index;
        while (at > 0) {
            const parent = (at - 1) / 2;
            const other = this.heap[parent];
            if (!alarm.before(other)) {
                break;
            }
            this.put(at, other);
            at = parent;
        }
        if (at === index) {
            while (at < this.heap.len() / 2) {
                let child = 2 * at + 1;
                if (child + 1 < this.heap.len() && this.heap[child + 1].before(this.heap[child])) {
                    child += 1;
                }
                const other = this.heap[child];
                if (!other.before(alarm)) {
                    break;
                }
                this.put(at, other);
                at = child;
            }
        }
        this.put(at, alarm);
    }

    add(this: mut<Deadlines>, ticket: uint64, due: int64): void {
        const alarm = new Alarm(due, ticket);
        const at = this.heap.len();
        if (at === 4294967295) {
            throw new Error("Too many timers");
        }
        this.positions.reserve(1);
        this.heap.push(alarm);
        this.place(at, alarm);
    }

    remove(this: mut<Deadlines>, ticket: uint64): void {
        const at = this.positions.remove(ticket);
        if (at === null) {
            return;
        }
        const last = this.heap.remove(this.heap.len() - 1);
        if (at < this.heap.len()) {
            this.place(at, last);
        }
    }

    elapsed(this: mut<Deadlines>, time: int64): uint64 {
        if (this.heap.len() === 0 || this.heap[0].due > time) {
            return 0;
        }
        const ticket = this.heap[0].ticket;
        this.remove(ticket);
        return ticket;
    }

    timeout(time: int64): int32 {
        if (this.heap.len() === 0) {
            return -1;
        }
        const due = this.heap[0].due;
        if (due <= time) {
            return 0;
        }
        const limit: int64 = 2147483647000000;
        if (time <= 9223372036854775807 - limit && due > time + limit) {
            return 2147483647;
        }
        return int32(1 + (due - time - 1) / 1000000);
    }
}

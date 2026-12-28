import { Queue } from "../collections/queue";

// The surrounding lock also protects the consumer's wait registrations.
export class Inbox<T> {
    private readonly limit: uint32;
    private accepting: boolean;
    private items: Queue<T>;

    constructor(capacity: uint32) {
        if (capacity === 0) throw new Error("Channel capacity must be positive");
        this.limit = capacity;
        this.accepting = true;
        this.items = new Queue<T>();
    }

    closed(): boolean { return !this.accepting; }
    pending(): boolean { return this.items.hasValue(); }
    full(): boolean { return this.items.count() === this.limit; }

    // True only for the transition which must wake an idle owner.
    put(this: mut<Inbox<T>>, value: owned<T>): boolean {
        if (!this.accepting) throw new Error("Channel closed");
        if (this.full()) throw new Error("Channel capacity exceeded");
        const first = !this.items.hasValue();
        this.items.push(move(value));
        return first;
    }

    take(this: mut<Inbox<T>>): T { return this.items.take(); }

    batch(this: mut<Inbox<T>>): T[] | null {
        if (!this.items.hasValue()) return null;
        return this.items.drain();
    }

    close(this: mut<Inbox<T>>): void { this.accepting = false; }

    abandon(this: mut<Inbox<T>>): Queue<T> {
        this.close();
        return replace(this.items, new Queue<T>());
    }
}

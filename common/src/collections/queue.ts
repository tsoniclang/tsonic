export class Queue<T> {
    private incoming: T[];
    private ready: T[];

    constructor() {
        this.incoming = [];
        this.ready = [];
    }

    count(): uint32 { return this.incoming.count + this.ready.count; }
    hasValue(): boolean { return this.incoming.count !== 0 || this.ready.count !== 0; }

    push(this: mut<Queue<T>>, value: owned<T>): void {
        this.incoming.add(move(value));
    }

    take(this: mut<Queue<T>>): T {
        if (this.ready.count === 0) {
            while (this.incoming.count !== 0) {
                this.ready.add(this.incoming.remove(this.incoming.count - 1));
            }
        }
        return this.ready.remove(this.ready.count - 1);
    }

    drain(this: mut<Queue<T>>): T[] {
        if (this.ready.count === 0) return replace(this.incoming, []);
        let result: T[] = [];
        result.reserve(this.count());
        while (this.hasValue()) result.add(this.take());
        return move(result);
    }

    clear(this: mut<Queue<T>>): void {
        this.ready.clear();
        this.incoming.clear();
    }
}

import { replace } from "../ownership";
export class Queue<T> {
    private incoming: T[];
    private ready: T[];

    constructor() {
        this.incoming = [];
        this.ready = [];
    }

    len(): uint32 {
        return this.incoming.len() + this.ready.len();
    }
    hasValue(): boolean {
        return this.incoming.len() !== 0 || this.ready.len() !== 0;
    }

    push(this: mut<Queue<T>>, value: owned<T>): void {
        this.incoming.push(move(value));
    }

    take(this: mut<Queue<T>>): T {
        if (this.ready.len() === 0) {
            while (this.incoming.len() !== 0) {
                this.ready.push(this.incoming.remove(this.incoming.len() - 1));
            }
        }
        return this.ready.remove(this.ready.len() - 1);
    }

    drain(this: mut<Queue<T>>): T[] {
        if (this.ready.len() === 0) {
            return replace(this.incoming, []);
        }
        let result: T[] = [];
        result.reserve(this.len());
        while (this.hasValue()) {
            result.push(this.take());
        }
        return move(result);
    }

    clear(this: mut<Queue<T>>): void {
        this.ready.clear();
        this.incoming.clear();
    }
}

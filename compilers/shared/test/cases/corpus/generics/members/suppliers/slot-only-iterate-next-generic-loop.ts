import { operators } from "lang:arithmetic";

interface Walk {
    [operators.iterate](): this;
    [operators.next](this: mut<this>): int32 | null;
}

class Counter {
    limit: int32;
    current: int32;
    constructor(limit: int32) {
        this.limit = limit;
        this.current = 0;
    }
    [operators.iterate](): Counter {
        return new Counter(this.limit);
    }
    [operators.next](this: mut<Counter>): int32 | null {
        if (this.current >= this.limit) {
            return null;
        }
        this.current += 1;
        return this.current;
    }
}

function total<T extends Walk>(values: T): int32 {
    let sum: int32 = 0;
    for (const item of values) {
        sum += item;
    }
    return sum;
}

export function run(): int32 {
    const source = new Counter(3);
    return total<Counter>(source);
}

import { drop } from "lang:classes";
class Entry {
    id: int32;
    log: mut<string[]>;

    constructor(id: int32, log: mut<string[]>) {
        this.id = id;
        this.log = log;
    }

    @drop
    close(this: mut<this>): void {
        this.log.push(`close ${this.id}`);
    }
}

function check(values: int32[], limit: int32): int32 {
    let sum = 0;
    for (let i: uint32 = 0; i < values.len(); i += 1) {
        sum += values[i];
    }
    if (sum > limit) {
        throw new Error(`${sum} is more than ${limit}`);
    }
    return sum;
}

function store(values: int32[], log: mut<string[]>): int32 {
    let first = new Entry(1, log);
    const second = new Entry(2, first.log);
    return check(values, 10) + second.id;
}

export function main(): void {
    let values: int32[] = [1, 2, 3];
    let log: string[] = [];
    const sum = store(values, log);
    values.push(sum);
    if (log[0] !== "close 2" || log[1] !== "close 1") {
        throw new Error(`${log[0]}, ${log[1]}`);
    }
    values.push(store(values, log));
}

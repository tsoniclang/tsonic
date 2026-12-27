class Counter {
    value: int32;
    constructor(start: int32) { this.value = start; }
    static initial(): int32 { return 2; }
    add(this: mut<Counter>, n: int32): void { this.value += n; }
    read(): int32 { return this.value; }
}

export function run(n: int32): int32 {
    let counter = new Counter(Counter.initial());
    counter.add(n);
    return counter.read();
}
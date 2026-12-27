class Counter {
    value: int32;
    constructor(start: int32) { this.value = start; }
    current(this: mut<Counter>): mut<int32> { return this.value; }
}
export function run(start: int32): int32 {
    let counter = new Counter(start);
    let place: mut<int32> = counter.current();
    place += 2;
    return counter.value;
}
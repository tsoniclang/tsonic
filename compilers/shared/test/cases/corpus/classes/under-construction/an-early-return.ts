class Span {
    low: int32;
    high: int32;
    constructor(low: int32, high: int32) {
        this.low = low;
        this.high = high;
        if (low <= high) { return; }
        this.low = high;
        this.high = low;
    }
}
export function run(low: int32, high: int32): int32 {
    const span = new Span(low, high);
    return span.low * 100 + span.high;
}

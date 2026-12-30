import { record, notes } from "./boundary";
class Span {
    low: int32;
    constructor(low: int32) {
        this.low = low;
        try {
            if (low > 0) { return; }
            record(1);
        } finally { record(2); }
        this.low = 0;
    }
}
export function run(low: int32): int32[] {
    const span = new Span(low);
    record(10 + span.low);
    return notes();
}

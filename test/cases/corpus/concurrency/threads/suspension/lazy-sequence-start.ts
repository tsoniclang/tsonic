import { record, notes } from "./boundary";
function* values(): Sequence<int32> { record(2); yield 3; }
export function run(): int32[] {
    const sequence = values();
    record(1);
    for (const n of move(sequence)) record(n);
    return notes();
}

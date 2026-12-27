import { later, record, drain } from "g";
export function run(): int32 {
    const f = later(() => { record(4); });
    const before = drain();
    const answer = f();
    if (answer !== "called") return 0;
    return before * 10 + drain();
}
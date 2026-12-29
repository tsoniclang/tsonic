import { Map } from "common:collections";
function work(): int32 {
    const m = new Map<string, int32>();
    return int32(m.len());
}
const answer: int32 = work();
export function run(): int32 { return answer; }
export function direct(): int32 { return work(); }
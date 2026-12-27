import { later } from "./turn";
const SLOW: boolean = false;
async function bad(): Task<void> { throw new Error("unreachable"); }
async function* rows(): AsyncSequence<int32> { if (SLOW) { await later(); yield 9; } yield 3; }
export async function run(): Task<int32> {
    let sum: int32 = 0;
    for await (const n of rows()) { sum += n; if (SLOW) { await later(); bad(); } }
    if (SLOW) { for await (const n of rows()) sum += n; }
    return sum;
}
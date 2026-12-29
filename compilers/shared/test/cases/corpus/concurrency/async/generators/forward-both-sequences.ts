async function* more(): AsyncSequence<int32> { yield 1; }
function* plain(): Sequence<int32> { yield 2; }
async function* both(): AsyncSequence<int32> { yield* more(); yield* plain(); }
export async function run(): Task<int32> {
    let digits: int32 = 0;
    for await (const n of both()) digits = digits * 10 + n;
    return digits;
}
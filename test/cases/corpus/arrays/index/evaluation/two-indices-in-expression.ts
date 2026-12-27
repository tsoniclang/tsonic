
function next(counter: mut<uint32>): uint32 {
    const index = counter;
    counter += 1;
    return index;
}

export function run(flag: boolean): int32 {
    const values: int32[4] = [1, 2, 4, 8];
    let counter = flag ? uint32(1) : uint32(0);
    return values[next(counter)] * 100 + values[next(counter)] * 10 + int32(counter);
}
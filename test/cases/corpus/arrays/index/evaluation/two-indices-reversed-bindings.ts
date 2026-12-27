
function next(counter: mut<uint32>): uint32 {
    const index = counter;
    counter += 1;
    return index;
}

export function run(flag: boolean): int32 {
    const values: int32[4] = [1, 2, 4, 8];
    let counter = flag ? uint32(1) : uint32(0);
    const right = values[next(counter)];
    const left = values[next(counter)];
    return left * 100 + right * 10 + int32(counter);
}

function first(counter: mut<uint32>): uint32 {
    counter += 1;
    return counter;
}

function second(counter: mut<uint32>): uint32 {
    const index = counter;
    counter += 2;
    return index;
}

export function run(flag: boolean): int32 {
    const values: int32[4] = [10, 20, 30, 40];
    let counter = flag ? uint32(0) : uint32(1);
    const picked = flag ? values[first(counter)] : values[second(counter)];
    return picked * 10 + int32(counter);
}
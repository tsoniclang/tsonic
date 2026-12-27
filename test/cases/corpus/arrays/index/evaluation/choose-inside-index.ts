
function first(counter: mut<uint32>): uint32 {
    const index = counter;
    counter += 1;
    return index;
}

function second(counter: mut<uint32>): uint32 {
    counter += 2;
    return counter - 2;
}

export function run(flag: boolean): int32 {
    const values: int32[4] = [10, 20, 30, 40];
    let counter = flag ? uint32(1) : uint32(0);
    const picked = values[flag ? first(counter) : second(counter)];
    return picked * 10 + int32(counter);
}
async function chain(depth: int32, n: int32): Task<int32> {
    const a = n * 3;
    const b = n ^ depth;
    if (depth === 0) {
        return n;
    }
    const v = await chain(depth - 1, n + 1);
    return (v + (a % 1000) + b + n) % 100000;
}
async function run(depth: int32, count: int32): Task<float64> {
    let sum = 0.0;
    for (let i: int32 = 0; i < count; i += 1) {
        const item = await chain(depth, i % 1000);
        sum += float64(item);
    }
    return sum;
}

export function depth2(count: int32): Task<float64> {
    return run(1, count);
}
export function depth12(count: int32): Task<float64> {
    return run(11, count);
}

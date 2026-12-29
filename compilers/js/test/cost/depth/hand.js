async function chain(depth, n) {
    const a = n * 3,
        b = n ^ depth;
    if (depth === 0) {
        return n;
    }
    const v = await chain(depth - 1, n + 1);
    return (v + (a % 1000) + b + n) % 100000;
}
async function direct(depth, count) {
    let sum = 0;
    for (let i = 0; i < count; i++) {
        sum += await chain(depth, i % 1000);
    }
    return sum;
}

export function depth2(count) {
    return direct(1, count);
}
export function depth12(count) {
    return direct(11, count);
}

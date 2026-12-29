export function sample(n) {
    const row = new Uint32Array([4, 5, 1]);
    const at = 2;
    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        sum += row[at] * i;
    }
    return sum;
}

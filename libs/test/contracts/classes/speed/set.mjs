export function sample(n) {
    const seen = new Set();
    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        seen.add(i);
        if (seen.has(i)) {
            sum += i;
        }
    }
    return sum;
}

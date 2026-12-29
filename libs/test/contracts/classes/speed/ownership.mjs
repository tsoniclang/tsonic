export function sample(n) {
    let value = 0;
    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        const old = value;
        value = i;
        sum += old;
    }
    return sum + value;
}

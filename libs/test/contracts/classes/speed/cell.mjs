export function sample(n) {
    const c = { value: 0 };
    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        c.value = i;
        sum += c.value;
    }
    return sum;
}

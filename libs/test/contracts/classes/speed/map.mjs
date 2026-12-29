export function sample(n) {
    const map = new Map();
    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        map.set(i, i);
        sum += map.get(i);
    }
    return sum;
}

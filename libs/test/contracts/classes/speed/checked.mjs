export function sample(n) {
    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        if (i > 0xffffffff - sum) {
            throw new RangeError();
        }
        sum += i;
    }
    return sum;
}

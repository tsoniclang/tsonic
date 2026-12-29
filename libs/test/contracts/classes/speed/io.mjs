// The stream stays rooted by process.stdout for this descriptor read.

export function sample(n) {

    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        const held = process.stdout;
        sum += held.fd * i;
    }
    return sum;
}

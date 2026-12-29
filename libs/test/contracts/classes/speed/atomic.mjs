export function sample(n) {
    const word = new Uint32Array(new SharedArrayBuffer(4));
    Atomics.store(word, 0, 1);
    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        sum += Atomics.add(word, 0, 1);
    }
    return sum;
}

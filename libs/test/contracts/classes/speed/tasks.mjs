export async function sample(n) {

    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        await new Promise(resolve => queueMicrotask(resolve));
        sum += i;
    }
    return sum;
}

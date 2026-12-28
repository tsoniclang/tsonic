export async function sample(n) {

    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        await new Promise(resolve => setTimeout(resolve, 1));
        sum += i;
    }
    return sum;
}

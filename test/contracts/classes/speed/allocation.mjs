export function sample(n) {

    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        const pair = { head: 0, value: i };
        sum += pair.value;
    }
    return sum;
}

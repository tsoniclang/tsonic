export function sample(n) {
    let held = false;
    let value = 0;
    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        if (held) {
            throw new Error("Reentered");
        }
        held = true;
        try {
            sum += ++value;
        } finally {
            held = false;
        }
    }
    return sum;
}

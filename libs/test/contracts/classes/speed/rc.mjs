// Same-turn live reads only. WeakRef cannot model deterministic retirement.

export function sample(n) {
    const root = { value: 1 };
    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        const alias = root;
        const weak = new WeakRef(alias);
        const strong = weak.deref();
        if (!strong) {
            throw new Error("Unexpected absence");
        }
        sum += strong.value * i;
    }
    return sum;
}

export async function sample(n) {
    let slot;
    async function send(item) {
        if (slot !== undefined) {
            throw new Error("Full");
        }
        slot = item;
    }
    async function receive() {
        const value = slot;
        slot = undefined;
        return value;
    }
    let sum = 0;
    for (let i = 1; i <= n; ++i) {
        await send(i);
        sum += await receive();
    }
    return sum;
}

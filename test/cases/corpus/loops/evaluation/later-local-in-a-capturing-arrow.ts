function stop(): never { throw new Error("stop"); }
function values(n: int32): int32[] { return [n]; }
export function run(): int32 {
    let seed: int32 = 6;
    const read: () => int32 = () => {
        let k: int32 = 1;
        try {
            for (const item of values(stop())) {
                const twice = item * 2;
                k += twice;
            }
        } catch (e) {
            const n = e.message === "stop" ? seed : 0;
            k += n;
        }
        const result = k * 10 + seed;
        return result;
    };
    return read();
}
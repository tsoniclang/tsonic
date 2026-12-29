export function run(param: int32): int32 {
    const local = param + 1;
    const inner: (slot: int32) => int32 = outer => {
        const read: () => int32 = () => outer + local;
        return read();
    };
    return inner(10);
}
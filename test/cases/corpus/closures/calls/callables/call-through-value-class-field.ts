class K {
    k: () => int32;
    constructor(k: owned<() => int32>) {
        this.k = move(k);
    }
}
export function run(x: int32): int32 {
    const c: () => int32 = () => x;
    const h = new K(move(c));
    return h.k();
}
class Box {
    total: Shared<Atomic<int32>>;
    constructor(total: Shared<Atomic<int32>>) { this.total = copy(total); }
    @drop end(this: mut<Box>): void { this.total.value.store(this.total.value.load() + 1); }
}
function stop(): never { throw new Error("x"); }
export function run(fail: boolean): int32 {
    const total = new Shared<Atomic<int32>>(new Atomic<int32>(0));
    try {
        const box: Box = fail ? stop() : new Box(total);
    } catch (e) { if (e.message !== "x") return -1; }
    return total.value.load();
}
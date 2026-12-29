function edit(x: mut<int32>): mut<int32> { return x; }
function clear(x: mut<int32 | null>): void { x = null; }
class Box {
    value: int32 | null;
    constructor() { this.value = 1; }
    apply(this: mut<Box>): int32 {
        if (this.value === null) return 0;
        let child: mut<int32> = edit(this.value);
        child += 1;
        const n = child;
        clear(this.value);
        return this.value === null ? n : 0;
    }
}
export function run(): int32 { let box = new Box(); return box.apply(); }
class Work {
    call: (() => int32) | null;
    constructor(f: owned<(() => int32) | null>) { this.call = move(f); }
    result(): int32 { if (this.call === null) return 1; return this.call(); }
}
function seven(): int32 { return 7; }
export function run(): int32 {
    const a = comptime(new Work(null));
    const b = new Work(seven);
    return a.result() + b.result();
}
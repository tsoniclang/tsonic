class Box { work: Task<void> | null; size: int32; constructor() { this.work = null; this.size = 1; } }
function make(): Box { return new Box(); }
export function run(): void {
    let n: int32 | null = null;
    try { n = make().size; } catch (e) { const nothing: null = n; }
}
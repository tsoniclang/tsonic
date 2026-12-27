class Box { work: Task<void> | null; constructor() { this.work = null; } }
export function run(box: owned<Box>): int32 {
    try { { const mine = move(box); } return 1; } catch (e) {}
}
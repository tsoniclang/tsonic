export function run(work: mut<Task<void> | null>): int32 {
    try { work = null; return 1; } catch (e) {}
}
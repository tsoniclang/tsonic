export function run(work: mut<Task<void> | null>): int32 {
    if (work !== null) return 0;
    try { work = null; return 1; } catch (e) {}
}
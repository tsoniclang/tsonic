export function run(items: mut<Task<void>[]>): int32 {
    try { items.clear(); return 1; } catch (e) {}
}
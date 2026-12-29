export function run(items: mut<Task<void>[]>): int32 {
    try { items.pop(); return 1; } catch (e) {}
}
export function run(items: mut<int32[]>): int32 {
    try { items.clear(); return 1; } catch (e) {}
}
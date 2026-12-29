export function run<T extends Clone>(items: mut<T[]>): int32 {
    try { items.clear(); return 1; } catch (e) {}
}
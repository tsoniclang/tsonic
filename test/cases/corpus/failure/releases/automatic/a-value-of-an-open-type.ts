export function run<T extends Copyable>(items: mut<T[]>): int32 {
    try { items.clear(); return 1; } catch (e) {}
}
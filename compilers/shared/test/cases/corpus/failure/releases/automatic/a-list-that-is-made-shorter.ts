export function run<T extends Clone>(items: mut<T[]>, value: T): int32 {
    try { items.resize(0, value); return 1; } catch (e) {}
}
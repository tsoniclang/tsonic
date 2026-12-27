function lock<T extends ImplicitlyCopyable>(m: Mutex<T | null>, value: T): int32 {
    using g = m.lock();
    if (g.value !== null) return 1;
    g.value = value;
    return g.value === null ? -1 : 2;
}
export function run(): int32 {
    const m = new Mutex<int32 | null>(null);
    return lock<int32>(m, 5) * 10 + lock<int32>(m, 6);
}
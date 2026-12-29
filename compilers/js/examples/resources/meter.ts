import { Arc, Weak } from "common:arc";
import { Atomic } from "common:atomic";
export function meter(initial: int32): Arc<Atomic<int32>> {
    return new Arc<Atomic<int32>>(new Atomic<int32>(initial));
}

export function observe(source: Arc<Atomic<int32>>): Weak<Atomic<int32>> {
    return source.downgrade();
}

export function update(source: Arc<Atomic<int32>>, value: int32): void {
    source.value.store(value);
}

export function read(source: Weak<Atomic<int32>>): int32 | null {
    const current = source.upgrade();
    if (current === null) {
        return null;
    }
    return current.value.load();
}

export function retain(source: Arc<Atomic<int32>>): Arc<Atomic<int32>> {
    return source.clone();
}

export function close(source: owned<Arc<Atomic<int32>>>): void {}

export function closeWeak(source: owned<Weak<Atomic<int32>>>): void {}

export function meter(initial: int32): Shared<Atomic<int32>> {
    return new Shared<Atomic<int32>>(new Atomic<int32>(initial));
}

export function observe(source: Shared<Atomic<int32>>): Weak<Atomic<int32>> {
    return source.weak();
}

export function update(source: Shared<Atomic<int32>>, value: int32): void {
    source.value.store(value);
}

export function read(source: Weak<Atomic<int32>>): int32 | null {
    const current = source.upgrade();
    if (current === null) {
        return null;
    }
    return current.value.load();
}

export function retain(source: Shared<Atomic<int32>>): Shared<Atomic<int32>> {
    return copy(source);
}

export function close(source: owned<Shared<Atomic<int32>>>): void {}

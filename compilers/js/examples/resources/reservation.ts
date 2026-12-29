function reserve(current: owned<Shared<Atomic<int32>>>, reset: boolean): Shared<Atomic<int32>> {
    try {
        return move(current);
    } finally {
        if (reset) {
            return new Shared<Atomic<int32>>(new Atomic<int32>(0));
        }
    }
}

export function start(initial: int32, reset: boolean): int32 {
    const current = new Shared<Atomic<int32>>(new Atomic<int32>(initial));
    const selected = reserve(move(current), reset);
    return selected.value.load();
}

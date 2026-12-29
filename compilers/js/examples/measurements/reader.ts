function latest(source: Shared<Atomic<int32>>): int32 {
    return source.value.load();
}

function reader(source: owned<Shared<Atomic<int32>>>): () => int32 {
    return move(() => latest(source));
}

function sum(first: () => int32, second: () => int32): int32 {
    return first() + second();
}

export function total(value: int32, increment: int32): int32 {
    const source = new Shared<Atomic<int32>>(new Atomic<int32>(value));
    const read = reader(move(source));
    return sum(read, () => increment);
}

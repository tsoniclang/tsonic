function read<T extends { value: int32 }>(x: T): int32 {
    return x.value;
}

export function run(): int32 {
    const record: { value: int32 } = { value: 7 };
    return read(record);
}

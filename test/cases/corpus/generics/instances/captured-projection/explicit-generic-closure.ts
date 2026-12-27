function label<T>(value: T, bias: int32, project: (x: T) => int32): int32 {
    const step = (n: int32): int32 => n + bias;
    return step(project(value));
}

export function f(which: int32): int32 {
    if (which === 0) return label<int32>(int32(5), 2, x => x);
    return label<boolean>(true, 3, x => x ? 0 : 2);
}
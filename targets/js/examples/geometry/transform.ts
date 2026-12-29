function apply(value: int32, transform: (input: int32) => int32): int32 {
    return transform(value);
}

export function translate(value: int32, offset: int32): int32 {
    return apply(value, (input: int32) => input + offset);
}

export function scale(factor: owned<int32>): (input: int32) => int32 {
    return move((input: int32) => input * factor);
}

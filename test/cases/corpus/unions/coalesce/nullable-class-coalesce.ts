class Reading implements ImplicitlyCopyable {
    value: int32;
    constructor(value: int32) { this.value = value; }
}

function read(input: Reading | null, fallback: int32): int32 {
    const chosen = input ?? new Reading(fallback);
    return chosen.value;
}

export function f(value: int32 | null): int32 {
    if (value === null) return read(null, 9);
    return read(new Reading(value), 9);
}
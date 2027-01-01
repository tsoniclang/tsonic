// Two functions whose names Mojo reserves for its own operators.
function originOf(value: int32): int32 {
    return value + 1;
}
function conformsTo(value: int32): int32 {
    return value + 2;
}
export function main(): void {
    if (originOf(1) + conformsTo(2) !== 6) {
        throw new Error("names");
    }
}

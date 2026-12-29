function plus(x: uint8, y: uint8): uint8 {
    if (x > 255 - y) {
        throw new Error("Overflow");
    }
    return x + y;
}
export function main(): void {
    if (plus(250, 5) !== 255) {
        throw new Error("Boundary");
    }
    try {
        plus(250, 6);
    } catch {
        return;
    }
    throw new Error("Overflow accepted");
}

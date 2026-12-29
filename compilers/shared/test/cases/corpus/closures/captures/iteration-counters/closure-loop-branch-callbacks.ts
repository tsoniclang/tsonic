export function f(seed: int32, delta: int32): int32 {
    let left: () => int32 = (): int32 => 0;
    let right: () => int32 = (): int32 => 0;
    let marks: int32 = 0;
    for (let i: int32 = 3; i > 0; i = i - 1) {
        let local: int32 = seed + i * 2;
        const amount = delta;
        let read = move((): int32 => {
            const old = local;
            local -= amount;
            return old;
        });
        const before = read();
        const after = read();
        if (i === 3) {
            left = move(read);
            marks = marks + before;
        } else if (i === 2) {
            right = move(read);
            marks = marks + after;
        } else {
            marks = marks + left() + right();
        }
    }
    return left() + right() + marks;
}
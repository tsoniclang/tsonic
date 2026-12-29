// The longest chain of 3n+1 below a limit, with 64 bits.
export function chains(limit: int32): int32 {
    let best = 0;
    for (let start = 1; start < limit; start += 1) {
        let value = int64(start);
        let length = 0;
        while (value !== 1) {
            value = value % 2 === 0 ? value / 2 : value * 3 + 1;
            length += 1;
        }
        if (length > best) {
            best = length;
        }
    }
    return best;
}

function fib(n: int32): int32 {
    return n < 2 ? n : fib(n - 1) + fib(n - 2);
}
export function calls(n: int32): int32 {
    return fib(n);
}

// A divisor that nobody knows before, so every division is checked.
export function divisions(count: int32, by: int32): int32 {
    let sum = 0;
    for (let i = 0; i < count; i += 1) {
        sum += i / (by + (i & 7)) + (i % (by + (i & 3)));
    }
    return sum;
}

export function series(count: int32): float64 {
    let sum: float64 = 0.0;
    let sign: float64 = 1.0;
    for (let i = 0; i < count; i += 1) {
        sum += sign / (2.0 * float64(i) + 1.0);
        sign = -sign;
    }
    return sum * 4.0;
}

function label(name: string, value: int32): string {
    return `${name}: ${value};`;
}

export function texts(count: int32, name: string): int32 {
    let found = 0;
    for (let i = 0; i < count; i += 1) {
        if (label(name, i) !== name) {
            found += 1;
        }
    }
    return found;
}

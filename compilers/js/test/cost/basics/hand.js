export function chains(limit) {
    let best = 0;
    for (let start = 1; start < limit; start++) {
        let value = BigInt(start);
        let length = 0;
        while (value !== 1n) {
            value = value % 2n === 0n ? value / 2n : BigInt.asIntN(64, value * 3n + 1n);
            length++;
        }
        best = Math.max(best, length);
    }
    return best;
}

function fib(n) {
    return n < 2 ? n : (fib(n - 1) + fib(n - 2)) | 0;
}

export function calls(n) {
    return fib(n);
}

export function divisions(count, by) {
    let sum = 0;
    for (let i = 0; i < count; i++) {
        const divisor = (by + (i & 7)) | 0,
            modulus = (by + (i & 3)) | 0;
        if (divisor === 0 || modulus === 0) {
            throw new RangeError("division by zero");
        }
        sum = (sum + Math.trunc(i / divisor) + (i % modulus)) | 0;
    }
    return sum;
}

export function series(count) {
    let sum = 0,
        sign = 1;
    for (let i = 0; i < count; i++) {
        sum += sign / (2 * i + 1);
        sign = -sign;
    }
    return sum * 4;
}

function label(name, value) {
    return `${name}: ${value};`;
}

export function texts(count, name) {
    let found = 0;
    for (let i = 0; i < count; i++) {
        if (label(name, i) !== name) {
            found++;
        }
    }
    return found;
}

export const raw = {
    divisions(count, by) {
        let sum = 0;
        for (let i = 0; i < count; i++) {
            const divisor = (by + (i & 7)) | 0,
                modulus = (by + (i & 3)) | 0;
            sum = (sum + Math.trunc(i / divisor) + (i % modulus)) | 0;
        }
        return sum;
    },
};

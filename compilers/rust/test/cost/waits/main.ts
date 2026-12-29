export function early(count: int32): int64 {
    let sum: int64 = 0;
    for (const item of numbers(count)) {
        if (item > count >> 1) {
            break;
        }
        sum += int64(item);
    }
    return sum;
}

export function returned(count: int32): int64 {
    let sum: int64 = 0;
    for (const item of numbers(count)) {
        if (item > count >> 1) {
            return sum;
        }
        sum += int64(item);
    }
    return -1;
}

export function throwing(count: int32): int64 {
    let sum: int64 = 0;
    const stop = (count >> 1) + 1;
    try {
        for (const item of numbers(count)) {
            sum += int64(100000 / (item - stop));
        }
    } catch (e) {
        return sum;
    }
    return -1;
}

export function continued(count: int32): int64 {
    let sum: int64 = 0;
    outer: for (let turn: int32 = 0; turn < 2; turn += 1) {
        for (const item of numbers(count)) {
            if (item > count >> 1) {
                continue outer;
            }
            sum += int64(item);
        }
        return -1;
    }
    return sum;
}

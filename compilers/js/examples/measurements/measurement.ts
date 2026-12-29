function measurement(value: int32, normalized: boolean): int32 | float64 {
    if (normalized) {
        return float64(value) / 100.0;
    }
    return value;
}

function clamp(value: mut<int32>): void {
    if (value < 0) {
        value = 0;
    }
    if (value > 100) {
        value = 100;
    }
}

function toPercent(value: int32 | float64): float64 {
    if (is<int32>(value)) {
        return float64(value);
    }
    return value * 100.0;
}

export function percent(value: int32, normalized: boolean): float64 {
    let reading = measurement(value, normalized);
    if (is<int32>(reading)) {
        clamp(reading);
    }
    return toPercent(reading);
}

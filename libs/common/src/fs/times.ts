function validateTime(value: float64): void {
    if (value !== value || value > 1.7976931348623157e308 || value < -1.7976931348623157e308) {
        throw new Error("ERR_INVALID_ARG_VALUE: The time in seconds must be finite");
    }
}

function seconds(value: float64): int64 {
    if (value < 0.0) {
        return 0;
    }
    if (value >= 9223372036854775808.0) {
        throw new Error("ERR_OUT_OF_RANGE: The time in seconds is not representable");
    }
    return int64(value);
}

function nanos(value: float64, whole: int64): int64 {
    return value < 0.0 ? -1 : int64((value - float64(whole)) * 1000000000.0);
}

export function fileTimes(atime: float64, mtime: float64): int64[4] {
    validateTime(atime);
    validateTime(mtime);
    const access = seconds(atime);
    const modified = seconds(mtime);
    return [access, nanos(atime, access), modified, nanos(mtime, modified)];
}

function validatePair(whole: int64, fraction: int64): void {
    if (whole === 0 && fraction === -1) {
        return;
    }
    if (fraction < 0 || fraction >= 1000000000) {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid nanoseconds");
    }
}

export function validatePairs(times: int64[4]): void {
    validatePair(times[0], times[1]);
    validatePair(times[2], times[3]);
}

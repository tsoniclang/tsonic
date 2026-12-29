import { unsafe } from "lang:unsafe";
import { zeroed } from "std::mem";
import { clock_gettime, timespec, CLOCK_REALTIME, CLOCK_MONOTONIC } from "libc";
import { Error as IoError } from "std::io";

function nanos(seconds: int64, fraction: int64): int64 {
    if (
        fraction < 0 ||
        fraction >= 1000000000 ||
        seconds < -9223372037 ||
        (seconds === -9223372037 && fraction < 145224192) ||
        seconds > 9223372036 ||
        (seconds === 9223372036 && fraction > 854775807)
    ) {
        throw new Error("EOVERFLOW: Clock reading exceeds the nanosecond range");
    }
    if (seconds < 0) {
        return (seconds + 1) * 1000000000 - (1000000000 - fraction);
    }
    return seconds * 1000000000 + fraction;
}

export function now(real: boolean): int64 {
    const clock = real ? CLOCK_REALTIME : CLOCK_MONOTONIC;
    let value = unsafe(() => zeroed<timespec>());
    if (unsafe(() => clock_gettime(clock, value)) !== 0) {
        throw IoError.last_os_error();
    }
    return nanos(value.tv_sec, value.tv_nsec);
}

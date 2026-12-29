import { cString, decodeUtf8 } from "./text";
import { unsafe } from "lang:unsafe";
import { localtime_r, strftime, tm } from "libc";
import { Error as IoError } from "std::io";
import { zeroed } from "std::mem";

export type Zone = { seconds: int32; name: string };

function local(seconds: int64): tm {
    const stamp: int64[1] = [seconds];
    let value = unsafe(() => zeroed<tm>());
    if (unsafe(() => localtime_r(stamp.slice(0), value)) === null) {
        throw IoError.last_os_error();
    }
    return move(value);
}

function abbreviation(value: tm): string {
    const format = cString("_%Z");
    let bytes: uint8[] = [];
    let capacity: uint32 = 32;
    while (true) {
        bytes.resize(capacity, 0);
        const size = unsafe(() => strftime(bytes.slice(0), uint64(capacity), format, value));
        if (size > 0) {
            if (size >= uint64(capacity)) {
                throw new Error("Invalid time zone name length");
            }
            return decodeUtf8(bytes.slice(1, uint32(size)), "Time zone name is not valid UTF-8");
        }
        if (capacity > 2147483647) {
            throw new Error("Time zone name is too large");
        }
        capacity *= 2;
    }
}

function offset(value: tm): int32 {
    if (value.tm_gmtoff < -2147483648 || value.tm_gmtoff > 2147483647) {
        throw new Error("Time zone offset exceeds int32");
    }
    return int32(value.tm_gmtoff);
}

function describe(value: tm): Zone {
    return { seconds: offset(value), name: abbreviation(value) };
}

function wallZone(seconds: int64): Zone {
    const before = local(seconds - 86400);
    const after = local(seconds + 86400);
    const first = offset(before);
    const last = offset(after);
    const candidate = local(seconds - int64(first));
    if (offset(candidate) === first) {
        return describe(candidate);
    }
    const other = local(seconds - int64(last));
    if (offset(other) === last) {
        return describe(other);
    }
    if (first < last && offset(candidate) === last && offset(other) === first) {
        return describe(other);
    }
    throw new Error("Local time does not resolve to a zone transition");
}

export function zone(time: int64, wall: boolean): Zone {
    const whole = time / 1000;
    const seconds = time % 1000 < 0 ? whole - 1 : whole;
    return wall ? wallZone(seconds) : describe(local(seconds));
}

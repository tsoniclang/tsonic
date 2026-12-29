import { now } from "platform:clock";
import { zone, type Zone } from "platform:date";
import { clockText, shortDate } from "../date";
import { floorDiv, type Moment } from "./calendar";
import { padded } from "./iso";
import { localMoment } from "./local";

export function nativeNow(): int64 {
    return floorDiv(now(true), 1000000);
}

export function nativeLocalInstant(localMilliseconds: int64): int64 {
    const location = zone(localMilliseconds, true);
    return localMilliseconds - int64(location.seconds) * 1000;
}

export function nativeLocalOffset(milliseconds: int64): int32 {
    return zone(milliseconds, false).seconds;
}

function localClock(m: Moment, location: Zone): string {
    const seconds = int64(location.seconds);
    const minutes = (seconds < 0 ? -seconds : seconds) / 60;
    const sign = seconds < 0 ? "-" : "+";
    const offset = padded(int32(minutes / 60), 2) + padded(int32(minutes % 60), 2);
    return clockText(m) + " GMT" + sign + offset + " (" + location.name + ")";
}

export function nativeToDateString(milliseconds: int64): string {
    return shortDate(localMoment(milliseconds, nativeLocalOffset(milliseconds)));
}

export function nativeToTimeString(milliseconds: int64): string {
    const location = zone(milliseconds, false);
    return localClock(localMoment(milliseconds, location.seconds), location);
}

export function nativeToString(milliseconds: int64): string {
    const location = zone(milliseconds, false);
    const m = localMoment(milliseconds, location.seconds);
    return shortDate(m) + " " + localClock(m, location);
}

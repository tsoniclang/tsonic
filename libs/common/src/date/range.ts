export const signedYearDigits: uint32 = 9;

// Use whole days with one further day available on either side for offsets.
const daysPerSide: int64 = 9_223_372_036_854_775_807 / 86_400_000 - 1;
const limit: int64 = daysPerSide * 86_400_000;

export function safeDay(days: int64): boolean {
    return days >= -daysPerSide && days < daysPerSide;
}

export function inRange(milliseconds: int64): boolean {
    return milliseconds >= -limit && milliseconds < limit;
}

export const signedYearDigits: uint32 = 6;

export function safeDay(days: int64): boolean {
    return days >= -100_000_001 && days <= 100_000_001;
}

export function inRange(milliseconds: int64): boolean {
    return milliseconds >= -8_640_000_000_000_000 && milliseconds <= 8_640_000_000_000_000;
}

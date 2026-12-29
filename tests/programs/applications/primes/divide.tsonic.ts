export const first: int32 = 2;

export function divides(small: int32, large: int32): boolean {
    return large % small === 0;
}

export function prime(value: int32): boolean {
    if (value < first) {
        return false;
    }
    for (let divisor = first; divisor * divisor <= value; divisor += 1) {
        if (divides(divisor, value)) {
            return false;
        }
    }
    return true;
}

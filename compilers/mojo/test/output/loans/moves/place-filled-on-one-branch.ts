// The place is a new value on one branch and an existing one on the other.
import { move } from "lang:ownership";
class Wide {
    readonly low: uint32[];
    constructor(low: owned<uint32[]>) {
        this.low = move(low);
    }
}
function turned(value: Wide): Wide {
    let low: uint32[] = [7];
    for (const n of value.low) {
        low.push(n);
    }
    return new Wide(move(low));
}
function length(value: Wide): uint32 {
    return value.low.len();
}
function size(value: Wide, negative: boolean): uint32 {
    return length(negative ? turned(value) : value);
}
function premise(stated: Wide | null): uint32 {
    return 2 * length(stated ?? new Wide([1, 2, 3, 4]));
}
export function main(): void {
    const value = new Wide([1, 2, 3]);
    if (size(value, true) !== 4 || size(value, false) !== 3) {
        throw new Error("size");
    }
    if (premise(null) !== 8 || premise(value) !== 6) {
        throw new Error("premise");
    }
}

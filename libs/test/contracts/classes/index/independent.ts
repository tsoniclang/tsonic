import { Copy } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
class Offset implements Copy {
    private readonly at: uint32;
    constructor(at: uint32) {
        if (at >= 3) {
            throw new Error("Out of range");
        }
        this.at = at;
    }
    read<T>(a: T[3]): borrow<T, a> {
        return unsafe(() => a[this.at]);
    }
}
export function main(): void {
    const values: uint32[3] = [1, 2, 3];
    if (new Offset(2).read(values) !== 3) {
        throw new Error("Read");
    }
}

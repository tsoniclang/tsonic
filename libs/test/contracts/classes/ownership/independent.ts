import { replace as exchange } from "lang:storage";
function swap<T>(a: mut<T>, b: owned<T>): origins<T, a> {
    return exchange(a, move(b));
}
export function main(): void {
    let a: uint32 = 4;
    if (swap(a, 9) !== 4 || a !== 9) {
        throw new Error("Swap");
    }
}

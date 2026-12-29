import { equal } from "platform:hash";

export function main(): void {
    const left: uint8[] = [91, 1, 2, 3, 4, 92];
    const right: uint8[] = [90, 89, 1, 2, 3, 4, 93];
    const first: uint8[] = [0, 2, 3, 4];
    const last: uint8[] = [1, 2, 3, 0];
    if (!equal(left.slice(1, 5), right.slice(2, 6))) {
        throw new Error("ranges");
    }
    if (!equal(left.slice(0, 0), right.slice(2, 2))) {
        throw new Error("empty");
    }
    if (equal(left.slice(1, 5), first) || equal(left.slice(1, 5), last)) {
        throw new Error("comparison");
    }
}

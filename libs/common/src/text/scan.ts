import { Position, start, end } from "./positions";
import { firstMatch } from "./needle";

export function scan(text: string, part: string, from: Position): Position | null {
    return firstMatch(part, from);
}

export function compareScalars(left: string, right: string): int32 {
    let a = start(left);
    let b = start(right);
    while (true) {
        const x = a.code();
        const y = b.code();
        if (x === null) {
            return y === null ? 0 : -1;
        }
        if (y === null) {
            return 1;
        }
        if (x < y) {
            return -1;
        }
        if (x > y) {
            return 1;
        }
        a = a.next() ?? end(left);
        b = b.next() ?? end(right);
    }
}

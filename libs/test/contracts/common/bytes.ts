import { asciiRun } from "./network/framing";
import { joinBytes } from "./text/join";

function checks(): boolean {
    const bytes: uint8[] = [255, 32, 126, 58, 33, 127, 0];
    if (asciiRun(bytes, 0) !== 0 || asciiRun(bytes.slice(1, 6), 58) !== 2) {
        throw new Error("marker");
    }
    if (asciiRun(bytes.slice(1, 6), 0) !== 4) {
        throw new Error("delimiter");
    }
    if (asciiRun(bytes.slice(1, 1), 0) !== 0 || asciiRun(bytes.slice(1, 3), 0) !== 2) {
        throw new Error("bounds");
    }
    let parts: uint8[][] = [[0, 255], [], [2, 1]];
    let joined = joinBytes(parts);
    if (joined.len() !== 4 || joined[0] !== 0 || joined[1] !== 255 || joined[2] !== 2 || joined[3] !== 1) {
        throw new Error("order");
    }
    joined[0] = 3;
    parts[2][0] = 9;
    if (parts[0][0] !== 0 || joined[2] !== 2) {
        throw new Error("alias");
    }
    const empty: uint8[][] = [];
    return joinBytes(empty).len() === 0;
}

const checked = comptime(checks());

export function main(): void {
    if (!checked || !checks()) {
        throw new Error("shared bytes");
    }
}

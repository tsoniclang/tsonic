import { midpoint } from "./pairs";

export function main(): void {
    if (midpoint(5.5, 8.0) !== 6.75 || midpoint(-4.0, 1.0) !== -1.5) {
        throw new Error("wrong imported midpoint");
    }
}

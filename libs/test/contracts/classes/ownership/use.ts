import { replace } from "common:ownership";

export function main(): void {
    let value: uint32[] = [1];
    const first = replace(value, [2, 3]);
    if (first[0] !== 1 || value.len() !== 2) {
        throw new Error("Exchange");
    }
}

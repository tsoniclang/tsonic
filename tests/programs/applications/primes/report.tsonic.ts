import { print } from "./console.js";

const separator = ", ";

function plural(count: int32, word: string): string {
    return count === 1 ? word : `${word}s`;
}

export function line(text: string, value: int32): string {
    return text === "" ? `${value}` : text + separator + `${value}`;
}

export function total(count: int32, sum: int64): void {
    print(`${count} ${plural(count, "prime")}, sum ${sum}`);
}

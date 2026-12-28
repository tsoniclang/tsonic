import { Sendable, Shareable } from "lang:capabilities";
import { Arena } from "./arena";

function send<T extends Sendable>(value: T): void {}
function share<T extends Shareable>(value: T): void {}

export function main(): void {
    const arena = new Arena(8);
    send(arena);
    share(arena);
}

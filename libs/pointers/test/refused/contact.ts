import { Allocator } from "@tsonic/pointers";
import { Arena } from "./arena";

function supply<A extends Allocator<uint32>>(arena: A): void {
    const word = arena.allocate(1);
    arena.release(word, 1);
}

export function main(): void {
    const arena = new Arena(8);
    supply(arena);
}

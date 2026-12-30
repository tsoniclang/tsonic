import { Word, init } from "lang:atomic";
class Counter<T extends Copy> {
    private readonly word: Word<T>;
    constructor(n: T) { this.word = init<T>(n); }
}
export const depth = new Counter<uint32>(0);

import { Word, init } from "lang:atomic";
import { int128 } from "lang:numbers";
class Atomic<T extends Copy> {
    private readonly word: Word<T>;
    constructor(v: T) { this.word = init<T>(v); }
}
export function run(): void { const counter = new Atomic<int128>(0); }

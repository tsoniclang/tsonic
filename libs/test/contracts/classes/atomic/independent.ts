import { Word, init, load, compareExchange } from "lang:atomic";
class Latch {
    private readonly word: Word<boolean>;
    constructor() {
        this.word = init<boolean>(false);
    }
    open(): boolean {
        return !compareExchange<boolean, 3, 1>(this.word, false, true);
    }
    ready(): boolean {
        return load<boolean, 1>(this.word);
    }
}
export function main(): void {
    const gate = new Latch();
    if (!gate.open() || gate.open() || !gate.ready()) {
        throw new Error("Latch");
    }
}

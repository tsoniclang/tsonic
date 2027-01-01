import { code as textCode, next as textNext, Position, start } from "common:text";
class Reader {
    text: string;
    at: Position;
    constructor(text: string) {
        this.text = text;
        this.at = text.start();
    }
    take(this: mut<Reader>): uint32 | null {
        const code = this.text.textCode(this.at);
        const next = this.text.textNext(this.at);
        if (next !== null) this.at = next;
        return code;
    }
}
export function run(text: string): string {
    let reader = new Reader(text);
    const a = reader.take() ?? 0;
    const b = reader.take() ?? 0;
    return `${a} ${b} ${reader.take() === null}`;
}

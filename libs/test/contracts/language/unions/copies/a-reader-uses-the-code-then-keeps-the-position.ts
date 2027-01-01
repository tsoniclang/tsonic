import { next as textNext, code as textCode, Position, start } from "common:text";
class Reader {
    readonly text: borrow<string, text>;
    at: Position;
    code: uint32;
    constructor(text: string) {
        this.text = text;
        this.at = text.start();
        this.code = 0;
    }
    take(this: mut<Reader>): boolean {
        const next = this.text.textNext(this.at);
        if (next === null) return false;
        this.code = this.text.textCode(next) ?? 1114112;
        this.at = next;
        return true;
    }
}
export function run(text: string): uint32 {
    let r = new Reader(text);
    if (!r.take()) return 0;
    return r.code;
}

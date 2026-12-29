import { Position, start } from "common:text";
class Reader {
    at: Position; code: uint32;
    constructor(text: string) { this.at = text.start(); this.code = 0; }
    take(this: mut<Reader>): boolean {
        const next = this.at.next();
        if (next === null) return false;
        this.code = next.code() ?? 1114112;
        this.at = next;
        return true;
    }
}
export function run(text: string): uint32 {
    let r = new Reader(text);
    if (!r.take()) return 0;
    return r.code;
}
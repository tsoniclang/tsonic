import { byteCount } from "common:text";
function measure(text: string, at: uint32): uint32 { return text.byteCount() * 10 + at; }
class Kept {
    source: string;
    constructor(source: string) { this.source = source; }
    grow(this: mut<Kept>): uint32 { this.source += "cd"; return this.source.byteCount(); }
    run(this: mut<Kept>): uint32 { return measure(this.source, this.grow()); }
}
export function run(text: string): uint32 { let kept = new Kept(text); return kept.run(); }
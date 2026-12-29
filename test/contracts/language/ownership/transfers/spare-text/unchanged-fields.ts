import { byteCount } from "common:text";
function measure(text: string, at: uint32): uint32 { return text.byteCount() + at; }
class Kept {
    source: string;
    at: uint32;
    constructor(source: string) { this.source = source; this.at = 1; }
    read(): uint32 { return measure(this.source, this.at); }
    change(this: mut<Kept>): uint32 { return measure(this.source, this.at); }
}
class View {
    readonly source: borrow<string, source>;
    at: uint32;
    constructor(source: string) { this.source = source; this.at = 1; }
    read(): uint32 { return measure(this.source, this.at); }
    change(this: mut<View>): uint32 { return measure(this.source, this.at); }
}
export function run(text: string): uint32 {
    let kept = new Kept(text);
    let view = new View(text);
    return kept.read() + kept.change() * 10 + view.read() * 100 + view.change() * 1000;
}
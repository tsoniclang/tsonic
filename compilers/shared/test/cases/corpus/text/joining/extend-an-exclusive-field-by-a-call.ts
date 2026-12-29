function tag(piece: string): string { return "[" + piece + "]"; }
class Writer {
    output: string;
    constructor() { this.output = ""; }
    put(this: mut<Writer>, s: string): void { this.output += s; this.output = this.output + tag(s); }
}
export function run(piece: string): string { let w = new Writer(); w.put(piece); w.put(piece); return w.output; }
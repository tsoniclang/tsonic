class Lines {
    private text: string;
    constructor() { this.text = ""; }
    add(this: mut<Lines>, next: string): void { this.text += next; }
    add(this: mut<Lines>, next: int32): void { this.text += `${next}`; }
    add(this: mut<Lines>, next: int32, times: int32): void { let i: int32 = 0; while (i < times) { this.add(next); i += 1; } }
    value(): string { return this.text; }
}
export function run(): string { let l = new Lines(); l.add("a"); l.add(1); l.add(2, 3); return l.value(); }
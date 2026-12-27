class Writer {
    output: string; unit: string; xs: uint8[]; ys: uint8[];
    constructor(unit: string) { this.output = ""; this.unit = unit; this.xs = []; this.ys = [1, 2]; }
    put(this: mut<Writer>): void {
        this.output += this.unit; this.xs = [...this.xs, ...this.ys];
    }
}
export function run(unit: string): string {
    let w = new Writer(unit); w.put(); w.put(); w.ys[0] = 7;
    return `${w.output}/${w.xs.count}/${w.xs[0]}/${w.xs[3]}`;
}
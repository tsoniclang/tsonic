import { record, notes } from "./boundary";
class Divide {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Divide>): void {
        try { record(6 / this.n); } catch { record(8); } finally { record(9); }
    }
}
export function run(n: int32): int32[] {
    { const x = new Divide(n); }
    return notes();
}

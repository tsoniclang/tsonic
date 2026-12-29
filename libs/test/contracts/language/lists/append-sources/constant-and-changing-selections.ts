import { join } from "common:text";
class Row { index: uint32; constructor(index: uint32) { this.index = index; } }
function change(xs: mut<string[]>, i: uint32, row: Row, part: string): void {
    xs[0] = xs[0] + part;
    xs[0] = xs[1] + part;
    xs[0] = xs[i] + part;
    xs[i] = xs[0] + part;
    xs[row.index] = xs[row.index] + part;
}
export function run(i: uint32): string {
    let xs: string[] = ["a", "b"]; change(xs, i, new Row(i), "!");
    return xs.join("/");
}
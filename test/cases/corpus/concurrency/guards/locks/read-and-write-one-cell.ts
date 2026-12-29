import { enclose, exclusive, open } from "lang:cell";
export function run(n: int32): int32 {
    let cell = enclose<int32>(n);
    const old = exclusive(cell) + 1;
    change(exclusive(cell), old);
    return open(move(cell));
}
function change(value: mut<int32>, next: int32): void { value = next; }

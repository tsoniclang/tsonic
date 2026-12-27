function make(): (string | null)[8] {
    let a = new (string | null)[8]();
    a[3] = "three";
    a[7] = "seven";
    return move(a);
}
const words = comptime(make());
export function run(i: uint32): string { return words[i] ?? "empty"; }
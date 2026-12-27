export function run(i: uint32, j: uint32, part: string): string {
    let a: string[] = ["a", "b"];
    a[i] += part;
    a[i] = a[i] + part;
    a[i] = a[j] + "!";
    return a[0] + "/" + a[1];
}
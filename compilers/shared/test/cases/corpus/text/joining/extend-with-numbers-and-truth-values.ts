export function run(n: int32, f: float32, yes: boolean): string {
    let a = "x";
    a = `${a} ${n} ${f} ${yes}`;
    return a;
}
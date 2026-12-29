export function run(x: boolean): string {
    return x && (1 / 0 === 0) ? "bad" : "ok";
}
function both(x: owned<string>, y: string): string { return x + y; }
function work(next: owned<string | null>): string {
    if (next === null) return "";
    const pair: string[] = [next, next];
    return pair[0] + pair[1] + both(next, next);
}
export function run(text: string): string { return work(text + text); }
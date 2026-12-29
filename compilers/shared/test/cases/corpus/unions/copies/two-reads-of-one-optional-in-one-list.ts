function work(next: owned<string | null>): string[] {
    if (next === null) return [];
    return [next, next];
}
export function run(text: string): string {
    const pair = work(text + text);
    return pair[0] + pair[1];
}
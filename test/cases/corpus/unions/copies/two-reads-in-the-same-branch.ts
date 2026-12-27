function work(next: owned<string | null>, use: boolean): string[] {
    if (next === null) return [];
    return use ? [next, next] : ["?", "!"];
}
export function run(text: string, use: boolean): string {
    const pair = work(text + text, use);
    return pair[0] + pair[1];
}
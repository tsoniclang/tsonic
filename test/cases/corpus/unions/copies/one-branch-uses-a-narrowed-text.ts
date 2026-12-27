function work(next: owned<string | null>, use: boolean): string {
    if (next === null) return "missing";
    if (use) return next;
    return "unused";
}
export function run(text: string, use: boolean): string { return work(text + text, use); }
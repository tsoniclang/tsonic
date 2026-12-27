function pick(main: (string), seen: boolean,): string {
    if (seen) { return main; }
    return "no";
}
export function run(): string { return pick("yes", true); }
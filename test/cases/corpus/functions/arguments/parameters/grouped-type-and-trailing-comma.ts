function mark(main: (string), seen: boolean,): string { return seen ? main : ""; }
export function run(): string { return mark("item", true); }
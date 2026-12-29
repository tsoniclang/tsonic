import { join } from "common:text";
export function run(): string {
    let all: string[] = [];
    const add = code<(l: mut<string[]>) => void>({ text: "l => l.push('one')", types: [] });
    const more = code<(l: mut<string[]>) => void>({ text: "(l) => { for (const x of [1, 2]) l.push(`${x}`); }", types: [] });
    add(all);
    more(all);
    return all.join(",");
}
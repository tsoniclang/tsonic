export function run(): string {
    let all: string[] = [];
    const add = code<(l: mut<string[]>) => void>({ text: "l => l.add('one')", types: [] });
    const more = code<(l: mut<string[]>) => void>({ text: "(l) => { for (const x of [1, 2]) l.add(`${x}`); }", types: [] });
    add(all);
    more(all);
    return all.join(",");
}
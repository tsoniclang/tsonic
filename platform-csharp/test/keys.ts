function suffix(text: string): string {
    return text.slice(text.start.next() ?? text.end, text.end);
}

export function main(): void {
    let table = new Map<string, uint32>();
    table.set(suffix("x猫"), 1);
    table.set("é", 2);
    table.set("é", 3);
    table.set("猫", 4);
    for (let i: uint32 = 0; i < 100; i += 1) table.set(`${i}`, i);
    if ((table.get(suffix("a猫")) ?? 0) !== 4 || table.count !== 103) throw new Error("equal keys");
    if ((table.get("é") ?? 0) !== 2 || (table.get("é") ?? 0) !== 3) throw new Error("scalar spelling");
    if ((table.remove("猫") ?? 0) !== 4 || table.has(suffix("a猫"))) throw new Error("remove");
}

export function at(index: Index<2>, items: string[2]): string {
    return index.of(items);
}

export function main(): void {
    let table = new Map<string, uint32>();
    const name = " ß ".trim().toUppercase();
    table.set(name, 3);
    if (name !== "SS" || !table.containsKey(name) || table[name] !== 3) {
        throw new Error("Lookup");
    }
    const words = "x,y".split(",");
    const grammar: RegExp = /,+/;
    if (words.join("") !== "xy" || "x,,y".replaceAll(grammar, "") !== "xy") {
        throw new Error("Text");
    }
    const error = new Error(name);
    if (error.message !== "SS") {
        throw new Error("Message");
    }
}

// A choice between texts that come as spans: inputs and a field.
class Names {
    readonly first: string;
    constructor(first: owned<string>) {
        this.first = move(first);
    }
}
function chosen(left: string, right: string, later: boolean): boolean {
    const text: borrow<string> = later ? right : left;
    return text === "ab";
}
function named(names: Names, other: string): boolean {
    const text: borrow<string> = other === "" ? names.first : other;
    return text === "first";
}
export function main(): void {
    const names = new Names("first");
    if (!chosen("ab", "abc", false) || chosen("ab", "abc", true) || !named(names, "") || named(names, "x")) {
        throw new Error("texts");
    }
}

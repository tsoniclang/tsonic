function word(name: string): string {
    switch (name) {
        case "if":
        case "for":
        case "do":
        case "while":
            return name + "_";
        default:
            return name;
    }
}

export function run(): boolean {
    return word("if") === "if_" && word("while") === "while_" && word("whale") === "whale" && word("") === "";
}

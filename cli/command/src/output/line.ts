// Whether a name can stand in the settings and in the files of every platform as it is.
export function plainName(name: string): boolean {
    for (const character of name) {
        const code = character.code;
        const letter =
            (code >= char("a").code && code <= char("z").code) || (code >= char("A").code && code <= char("Z").code);
        const digit = code >= char("0").code && code <= char("9").code;
        if (!letter && !digit && !"-_.:/@".contains(string.fromCode(code) ?? " ")) {
            return false;
        }
    }
    return !name.isEmpty;
}

// A leading dash needs a path prefix even inside shell quotes.
export function pathArgument(path: string): string {
    return path.startsWith("-") ? "./" + path : path;
}

export function commandLine(words: Slice<string>): string {
    let result: string[] = [];
    for (const word of words) {
        result.add(plainName(word) ? word : "'" + word.split("'").join("'\\''") + "'");
    }
    return result.join(" ");
}

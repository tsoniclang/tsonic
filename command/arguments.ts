// The words after the name of the program.

export class Request {
    // `new`, `check`, `build`, `help`, `--help` or `--version`.
    readonly command: string;
    // The name of the library that `new` makes.
    readonly library: string | null;
    readonly findings: uint32;

    constructor(command: string, library: string | null, findings: uint32) {
        this.command = command;
        this.library = library;
        this.findings = findings;
    }
}

const defaultFindings: uint32 = 200;

export function usage(program: string): string {
    return `Usage: ${program} new   [--library NAME]
       ${program} check [--diagnostics COUNT]
       ${program} build [--diagnostics COUNT]
       ${program} help
       ${program} --help | --version

new      creates the Tsonic files in this folder
help     prints the setup commands and handbook page for this platform
check    finds everything that build finds, and writes nothing
build    checks the package and writes the output
`;
}

// `null` if the words have another form.
export function requestOf(words: Slice<string>): Request | null {
    if (words.count === 0) return null;
    const command = words[0];
    const alone = words.count === 1;
    if (command === "help" || command === "--help" || command === "--version") return alone ? new Request(command, null, defaultFindings) : null;
    if (command !== "new" && command !== "check" && command !== "build") return null;
    if (alone) return new Request(command, null, defaultFindings);
    if (words.count !== 3) return null;
    if (command === "new") return words[1] === "--library" ? new Request(command, words[2], defaultFindings) : null;
    if (words[1] !== "--diagnostics") return null;
    const count = uint32.parse(words[2]);
    return count === null || count === 0 ? null : new Request(command, null, count);
}

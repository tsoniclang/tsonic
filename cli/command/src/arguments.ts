// The words after the name of the program.

export class Request {
    // `new`, `check`, `build`, `help`, `--help` or `--version`.
    readonly command: string;
    // The name of the library that `new` makes.
    readonly library: string | null;
    readonly findings: uint32;
    readonly test: boolean;

    constructor(command: owned<string>, library: owned<string | null>, findings: uint32, test: boolean) {
        this.test = test;
        this.command = command;
        this.library = library;
        this.findings = findings;
    }
}

const defaultFindings: uint32 = 200;

export function usage(program: string): string {
    return `Usage: ${program} new   [--library NAME]
       ${program} check [--test] [--diagnostics COUNT]
       ${program} build [--test] [--diagnostics COUNT]
       ${program} help
       ${program} --help | --version

new      creates the Tsonic files in this folder
help     prints the setup commands and handbook page for this platform
check    finds everything that build finds, and writes nothing
build    checks the package and writes the output
--test   keep bounds checks on acknowledged accesses
`;
}

// `null` if the words have another form.
export function requestOf(words: Slice<string>): Request | null {
    if (words.len() === 0) {
        return null;
    }
    const command: borrow<string> = words[0];
    const alone = words.len() === 1;
    if (command === "help" || command === "--help" || command === "--version") {
        return alone ? new Request(command, null, defaultFindings, false) : null;
    }
    if (command !== "new" && command !== "check" && command !== "build") {
        return null;
    }
    if (alone) {
        return new Request(command, null, defaultFindings, false);
    }
    if (command === "new") {
        return words.len() === 3 && words[1] === "--library"
            ? new Request(command, words[2], defaultFindings, false)
            : null;
    }
    let test = false;
    let count: uint32 | null = null;
    for (let i: uint32 = 1; i < words.len(); i += 1) {
        if (words[i] === "--test" && !test) {
            test = true;
        } else if (words[i] === "--diagnostics" && count === null && i + 1 < words.len()) {
            i += 1;
            count = parseUint32(words[i]);
            if (count === null || count === 0) {
                return null;
            }
        } else {
            return null;
        }
    }
    return new Request(command, null, count ?? defaultFindings, test);
}

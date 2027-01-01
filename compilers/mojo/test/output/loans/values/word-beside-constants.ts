// A word of a list is compared with several constants.
class Request {
    readonly command: string;
    readonly count: uint32;
    constructor(command: owned<string>, count: uint32) {
        this.command = command;
        this.count = count;
    }
}
function requestOf(words: Slice<string>): Request | null {
    if (words.len() === 0) {
        return null;
    }
    const command: borrow<string> = words[0];
    const alone = words.len() === 1;
    if (command === "help" || command === "--help" || command === "--version") {
        return alone ? new Request(command, 1) : null;
    }
    if (command !== "new" && command !== "check") {
        return null;
    }
    return new Request(command, words.len());
}
export function main(): void {
    const one = requestOf(["help"]);
    const two = requestOf(["new", "x"]);
    if (one === null || one.command !== "help" || two === null || two.count !== 2 || requestOf(["y"]) !== null) {
        throw new Error("words");
    }
}

import { commandLine, pathArgument } from "@command/output/line";

// The line printed after a build and used in a new application.
export function buildLine(output: string, archives: Slice<string>): string {
    const place = pathArgument(output);
    let words: string[] = ["mojo", "build", "-I", place, place + "/start.mojo", "-o", "app"];
    for (const path of archives) {
        words.push("-Xlinker");
        words.push(path);
    }
    return commandLine(words);
}

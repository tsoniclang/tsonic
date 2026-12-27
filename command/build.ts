import { commandLine, pathArgument } from "@command/output/line";

// The line printed after a build and used in a new application.
export function buildLine(output: string): string {
    const place = pathArgument(output);
    return commandLine(["mojo", "build", "-I", place, place + "/start.mojo", "-o", "app"]);
}

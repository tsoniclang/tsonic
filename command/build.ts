import { commandLine, pathArgument } from "@command/output/line";

export function buildLine(output: string): string {
    const place = pathArgument(output);
    return commandLine(["dotnet", "publish", place + "/Tsonic.Program.csproj", "-c", "Release", "-o", place + "/publish"]);
}

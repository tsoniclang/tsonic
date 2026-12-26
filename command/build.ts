import { commandLine } from "@command/output/line";

export function buildLine(): string { return commandLine(["dotnet", "build", "-c", "Release"]); }

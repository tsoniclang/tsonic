import { commandLine } from "@command/output/line";

export function buildLine(targets: string | null): string {
    let argumentsList: string[] = ["dotnet", "build", "-c", "Release"];
    if (targets !== null) {
        argumentsList.add("-p:CustomAfterMicrosoftCommonTargets=" + targets);
    }
    return commandLine(argumentsList);
}

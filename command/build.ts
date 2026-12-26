import { plainName } from "@command/output/create";

export function buildLine(output: string): string {
    const place = plainName(output) ? output : "'" + output.split("'").join("'\\''") + "'";
    return `dotnet publish ${place}/Tsonic.Program.csproj -c Release -o ${place}/publish`;
}

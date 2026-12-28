import { CSharpFile } from "./files.js";

export function startModule(method: string, waits: boolean): CSharpFile {
    const entry = `M0.${method}()` + (waits ? ".Join()" : "");
    return new CSharpFile("generated/Start.cs", `namespace Tsonic.Generated;
internal static class Start
{
    public static int Main() => Loop.MainProgram(() => ${entry});
}
`);
}

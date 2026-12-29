import { CSharpFile } from "./files.js";

// LLD 5 §11. A selected start owns the executor. Plain main needs none.
export function startModule(method: string, fails: boolean): CSharpFile {
    const call = `M0.${method}();`;
    const entry = fails
        ? `try
        {
            ${call}
        }
        catch (global::Tsonic.Runtime.Fault failure)
        {
            global::System.Console.Error.WriteLine("Error: " + failure.Message);
            if (failure.Origin is { } at)
            {
                global::System.Console.Error.WriteLine($"    at {at.Path}:{at.Line}:{at.Column}");
            }
            return 1;
        }`
        : call;
    return new CSharpFile(
        "generated/Start.cs",
        `namespace Tsonic.Generated;
internal static class Start
{
    public static int Main()
    {
        ${entry}
        return global::System.Environment.ExitCode;
    }
}
`,
    );
}

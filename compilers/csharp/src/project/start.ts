import { CSharpFile } from "./files.js";

export function startModule(method: string, waits: boolean, driven: boolean): CSharpFile {
    if (driven) {
        return new CSharpFile(
            "generated/Start.cs",
            `namespace Tsonic.Generated;
internal static class Start
{
    public static void Main() => M0.${method}();
}
`,
        );
    }
    const entry = `M0.${method}()` + (waits ? ".Join()" : "");
    return new CSharpFile(
        "generated/Start.cs",
        `namespace Tsonic.Generated;\nusing global::Tsonic.Runtime;
internal static class Start
{
    public static int Main() => global::Tsonic.Runtime.Loop.MainProgram(() => ${entry});
}
`,
    );
}

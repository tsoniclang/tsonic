import { CSharpFile } from "./files.js";

export function startModule(method: uint32, tasks: boolean, waits: boolean): CSharpFile {
    const entry = `M0.F${method}()` + (waits ? ".Join()" : "");
    const main = tasks ? `int Main() => Loop.MainProgram(() => ${entry});` : `void Main() => ${entry};`;
    return new CSharpFile("generated/Start.cs", `namespace Tsonic.Generated;
internal static class Start
{
    public static ${main}
}
`);
}

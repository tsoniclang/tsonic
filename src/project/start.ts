import { CSharpFile } from "./files.js";

export function startModule(method: uint32): CSharpFile {
    return new CSharpFile("generated/Start.cs", `namespace Tsonic.Generated;
internal static class Start
{
    public static void Main() => M0.F${method}();
}
`);
}

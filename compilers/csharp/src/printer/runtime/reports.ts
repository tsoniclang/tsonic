// Part 6 §18. A fault owns its payload and one claim bit for its whole lifetime.
export function reportSource(host: boolean, claim: boolean): string {
    if (!host && !claim) {
        return "";
    }
    const contract = "global::Tsonic.Native.IHostFailure";
    const implementsHost = host ? " : " + contract : "";
    let lines: string[] = [
        "#nullable enable",
        "namespace Tsonic.Runtime;",
        "internal sealed partial class Fault" + implementsHost,
        "{",
    ];
    if (claim) {
        lines.push("    internal bool Offered;");
    }
    if (host) {
        lines.push("    internal uint? Kind { get; private init; }");
        lines.push("    internal int? Number { get; private init; }");
        lines.push("    internal string? Code { get; private init; }");
        lines.push("    internal string? Place { get; private init; }");
        lines.push(`    uint? ${contract}.Kind => Kind;`);
        lines.push(`    int? ${contract}.Number => Number;`);
        lines.push(`    string? ${contract}.Code => Code;`);
        lines.push(`    string? ${contract}.Place => Place;`);
        lines.push(
            "    internal static Fault Host(uint? kind, int? number, string? code, string message, string place)",
        );
        lines.push("        => new Fault(message) { Kind = kind, Number = number, Code = code, Place = place };");
    }
    lines.push("}");
    return lines.join("\n") + "\n";
}

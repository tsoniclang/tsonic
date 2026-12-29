// Part 6 §18. A fault owns its payload and one claim bit for its whole lifetime.
export function reportSource(host: boolean, claim: boolean): string {
    if (!host && !claim) {
        return "";
    }
    let lines: string[] = ["namespace Tsonic.Runtime;", "internal sealed partial class Fault", "{"];
    if (claim) {
        lines.push("    internal bool Offered;");
    }
    if (host) {
        lines.push("    internal uint? Kind { get; private init; }");
        lines.push("    internal int? Number { get; private init; }");
        lines.push("    internal Text? Code { get; private init; }");
        lines.push("    internal Text? Place { get; private init; }");
        lines.push("    internal static Fault Host(uint? kind, int? number, Text? code, Text message, Text place)");
        lines.push("        => new Fault(message) { Kind = kind, Number = number, Code = code, Place = place };");
    }
    lines.push("}");
    return lines.join("\n") + "\n";
}

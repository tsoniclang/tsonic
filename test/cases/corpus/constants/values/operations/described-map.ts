function text(t: TypeAst): string { return is<BasicType>(t) ? t.name : "?"; }
function inspect(t: TypeAst): string {
    if (!is<MapType>(t)) return "other";
    return text(ast(t.key)) + ":" + text(ast(t.value));
}
const answer = comptime(inspect(ast<Map<string, int32>>()));
export function run(): string { return answer; }
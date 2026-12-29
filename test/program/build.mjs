import ts from "typescript";
export { compileClient } from "../../bootstrap/client.mjs";

// Write test declarations as source before the project is collected.
const compact = s => s.replace(/\s/g, "");
const empty = x => x && typeof x === "object" && !Object.keys(x).length;
const literal = x => !x || typeof x !== "object" ? JSON.stringify(x)
    : Array.isArray(x) ? "[" + x.map(literal).join(", ") + "]"
    : "{ " + Object.entries(x).filter(([, v]) => v !== undefined).map(([k, v]) => k + ": " + literal(v)).join(", ") + " }";

function annotation(facts, params, members = []) {
    const { inputs = [], ...whole } = facts;
    for (const key of ["receiver", "result", "types"]) if (empty(whole[key])) delete whole[key];
    const fields = [...members];
    for (const [i, row] of inputs.entries()) {
        if (!row || empty(row)) continue;
        if (!params[i]) throw Error("Missing parameter " + i + " " + JSON.stringify(facts));
        fields.push(params[i].name.getText() + ": native(" + literal(row) + ")");
    }
    return "native(" + literal(whole) + ")" + (fields.length ? ", { " + fields.join(", ") + " }" : "");
}

export function inlineDeclarations(text, entries) {
    if (!entries.length) return text;
    const file = ts.createSourceFile("input.ts", text, ts.ScriptTarget.Latest, true);
    const positions = [];
    const rows = new Map(entries.map(({ name, facts }) => [compact(name), facts ?? {}]));
    function read(name, decl) {
        const parameters = (decl.parameters ?? []).filter(p => p.name.getText() !== "this");
        const signature = name + "(" + parameters.map(p => compact(p.type.getText())).join(",") + ")";
        const key = rows.has(signature) ? signature : name;
        const facts = rows.get(key);
        if (!facts) return null;
        rows.delete(key);
        return { facts, parameters };
    }
    for (const decl of file.statements) {
        const name = decl.name?.getText();
        if (!name) continue;
        const own = read(name, decl);
        const members = [];
        for (const member of decl.members ?? []) {
            const label = ts.isConstructorDeclaration(member) ? "constructor" : member.name?.getText();
            const data = read(name + "." + label, member);
            if (!data) continue;
            const value = annotation(data.facts, data.parameters);
            members.push(label + ": " + (value.includes("), { ") ? "[" + value + "]" : value));
        }
        if (!own && !members.length) continue;
        const marker = own ? annotation(own.facts, own.parameters, members) : "{ " + members.join(", ") + " }";
        positions.push([decl.getStart(), "attr(" + marker + ");\n"]);
    }
    if (rows.size) throw Error("Missing " + [...rows].join(", "));
    if (positions.length && !text.includes('"lang:attributes"')) {
        positions.unshift([0, 'import { attr, native } from "lang:attributes";\n']);
    }
    for (const [at, marker] of positions.toReversed()) text = text.slice(0, at) + marker + text.slice(at);
    return text;
}

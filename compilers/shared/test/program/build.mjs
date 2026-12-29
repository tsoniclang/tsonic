import ts from "typescript";
import { inlineDeclarations as inline } from "../../bootstrap/statements.mjs";
export { compileClient } from "../../bootstrap/client.mjs";

// Write test declarations as source before the project is collected.
const compact = s => s.replace(/\s/g, "");
export function inlineDeclarations(text, entries) {
    if (!entries.length) {
        return text;
    }
    const file = ts.createSourceFile("input.ts", text, ts.ScriptTarget.Latest, true);
    const declarations = [];
    const rows = new Map(entries.map(({ name, facts }) => [compact(name), facts ?? {}]));
    function read(name, decl) {
        const parameters = (decl.parameters ?? []).filter(p => p.name.getText() !== "this");
        const signature = name + "(" + parameters.map(p => compact(p.type.getText())).join(",") + ")";
        const key = rows.has(signature) ? signature : name;
        const facts = rows.get(key);
        if (!facts) {
            return null;
        }
        rows.delete(key);
        const selector = key === signature ? JSON.stringify(key.slice(key.indexOf(".") + 1)) : null;
        return { facts, selector, parameters: parameters.map(p => ({ name: p.name.getText() })) };
    }
    for (const decl of file.statements) {
        const name = decl.name?.getText();
        if (!name) {
            continue;
        }
        const own = read(name, decl);
        const members = [];
        for (const member of decl.members ?? []) {
            const label = ts.isConstructorDeclaration(member) ? "constructor" : member.name?.getText();
            const data = read(name + "." + label, member);
            if (!data) {
                continue;
            }
            members.push({ name: data.selector ?? label, ...data });
        }
        if (own || members.length) {
            declarations.push({ start: decl.getStart(), ...own, members });
        }
    }
    if (rows.size) {
        throw Error("Missing " + [...rows].join(", "));
    }
    return inline({ text, declarations }).text;
}

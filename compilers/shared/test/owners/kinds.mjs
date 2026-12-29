// Every kind of node that the syntax reader makes, from the source of the frontend: the classes in the union of all nodes. A
// class with a role or an operator stands for one kind for each value of it.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const source = join(import.meta.dirname, "../../src");
const files = readdirSync(join(source, "syntax"), { recursive: true })
    .filter(file => file.endsWith(".ts"))
    .map(file => "syntax/" + file.replaceAll("\\", "/"))
    .map(file => ({ file: file.slice(0, -3), text: readFileSync(join(source, file), "utf8") }));
const all = files.map(entry => entry.text).join("\n");

function members(name) {
    const union = new RegExp(`^export type ${name} = ([^;]*);`, "m").exec(all)?.[1];
    return union === undefined ? [name] : union.split("|").flatMap(part => members(part.trim()));
}

function classOf(name) {
    const found = files
        .map(({ file, text }) => ({
            file,
            fields: new RegExp(`^(?:export )?class ${name} [^]*?^}`, "m").exec(text)?.[0],
        }))
        .find(entry => entry.fields !== undefined);
    if (found === undefined) {
        throw new Error("No class " + name);
    }
    return found;
}

const labels = type =>
    [...all.matchAll(new RegExp(`^export const \\w+ = new ${type}\\("(\\w+)"\\);`, "gm"))].map(found => found[1]);

export const nodeKinds = members("Production").map(name => {
    const { file, fields } = classOf(name);
    if (name === "Routine") {
        return { name, file, label: "modifiers.role.label", kinds: labels("RoutineRole") };
    }
    if (/readonly label: NodeKind;/.test(fields)) {
        return { name, file, label: "label", kinds: labels(name) };
    }
    const [, field, type] = /readonly (role|operator): (\w+);/.exec(fields) ?? [];
    return field === undefined
        ? { name, file, label: null, kinds: [name] }
        : { name, file, label: field + ".label", kinds: labels(type) };
});

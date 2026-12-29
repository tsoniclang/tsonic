// Select the target file for an operation of the test boundary, before checking the program.
import { readFileSync } from "node:fs";

const library = readFileSync(new URL("./boundary/boundary.mojo.ts", import.meta.url), "utf8");
const functions = new Map([
    ["boundary#consumer", "cors"],
    ["boundary#nested", "nested"],
    ["boundary#laterCall", "later"],
    ["boundary#each", "all"],
]);

function source(row, text, named) {
    return {
        ...row,
        logical: row.logical ?? "boundary.ts",
        path: "src/boundary.mojo.ts",
        text,
        bytes: Buffer.from(text),
        named,
        said: text,
    };
}

function targetLibrary(row) {
    const declaration = row.items.find(item => functions.has(item.id));
    if (!declaration) {
        return null;
    }
    const { id, name } = declaration;
    const operation = id === "boundary#consumer" && name === "get" ? "consumer" : functions.get(id);
    const named = row.items.filter(item => item !== declaration);
    const binding = operation === name ? name : operation + " as " + name;
    return source({ instance: row.instance, module: row.module }, library + "\nexport { " + binding + " };\n", named);
}

// These operations use a class or an interface declared in the same source. Keep its declaration and the signature.
const bodies = new Map([
    ["boundary#same/pass", "return move(x);"],
    ["boundary#first/first", "return n;"],
    ["boundary#forward/get", "return (next: owned<() => void>): void => { next(); };"],
]);

function targetModule(row) {
    if (!row.named) {
        return row;
    }
    let text = row.text;
    const named = [];
    for (const item of row.named) {
        const body = bodies.get(item.id + "/" + item.name);
        if (body === undefined) {
            named.push(item);
            continue;
        }
        const head = "export declare function " + item.name + "(";
        const start = text.indexOf(head),
            end = text.indexOf(";", start);
        if (start < 0 || end < 0) {
            throw new Error("Missing declaration of " + item.id);
        }
        const signature = text.slice(start, end).replace("declare ", "");
        text = text.slice(0, start) + signature + " { " + body + " }" + text.slice(end + 1);
    }
    return text === row.text ? row : source(row, text, named);
}

export function targetFiles(project) {
    const modules = project.modules.map(targetModule),
        libraries = [];
    for (const row of project.libraries ?? []) {
        const file = targetLibrary(row);
        if (file === null) {
            libraries.push(row);
        } else {
            modules.push(file);
        }
    }
    return { ...project, modules, libraries };
}

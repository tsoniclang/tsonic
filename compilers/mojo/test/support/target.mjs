// Select the target file for an operation of the test boundary, before checking the program.
import { readFileSync } from "node:fs";

const library = readFileSync(new URL("./boundary/boundary.mojo.ts", import.meta.url), "utf8");
const functions = new Map([
    ["boundary#consumer", "cors"],
    ["boundary#nested", "nested"],
    ["boundary#laterCall", "later"],
    ["boundary#each", "all"],
]);

function source(row, text) {
    return {
        ...row,
        logical: row.logical ?? "boundary.ts",
        path: "src/boundary.mojo.ts",
        text,
        bytes: Buffer.from(text),
    };
}

function targetLibrary(row) {
    const declaration = row.items.find(item => functions.has(item.id));
    if (!declaration) {
        return null;
    }
    const { id, name } = declaration;
    const operation = id === "boundary#consumer" && name === "get" ? "consumer" : functions.get(id);
    const binding = operation === name ? name : operation + " as " + name;
    return source({ instance: row.instance, module: row.module }, library + "\nexport { " + binding + " };\n");
}

export function targetFiles(project) {
    const maps = [...project.maps];
    const modules = [...project.modules],
        libraries = [];
    for (const row of project.libraries ?? []) {
        const file = targetLibrary(row);
        if (file === null) {
            libraries.push(row);
        } else {
            // The functions that observe callback order retain their original reader descriptions.
            const items = row.items.filter(item => !functions.has(item.id));
            const module = row.module + "-observations";
            maps.push([row.instance, "observations", [row.instance, module]]);
            libraries.push({ ...row, module, items });
            modules.push(file);
        }
    }
    return { ...project, modules, libraries, maps };
}

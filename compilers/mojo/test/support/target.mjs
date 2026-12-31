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
    // Only a library described in the case has items. Another one keeps its own text.
    const declaration = row.items?.find(item => functions.has(item.id));
    if (!declaration) {
        return null;
    }
    const { id, name } = declaration;
    const operation = id === "boundary#consumer" && name === "get" ? "consumer" : functions.get(id);
    const binding = operation === name ? name : operation + " as " + name;
    return source({ instance: row.instance, module: row.module }, library + "\nexport { " + binding + " };\n");
}

// Turn the shared one-turn declaration into a task on the same checked frame queue as other jobs.
const later = `import { attr, native } from "lang:attributes";
import { accept } from "case:frame";
type Register = (resume: owned<(error: owned<Error | null>) => void>) => void;
type Detach = () => void;
attr(native({ runtime: "task.suspend", thread: "any", executor: "caller", requires: "nothing",
    reenters: true, fails: true, failslater: true, failsclose: true }), {
    register: native({ keeps: false, calls: ["during"], accepts: "native" }),
    detach: native({ keeps: true, calls: ["later"], accepts: "native" })
});
declare function suspend(register: owned<Register>, detach: owned<Detach>): Task<void>;
function queue(resume: owned<(error: owned<Error | null>) => void>): void {
    accept(move((): boolean | null => {
        resume(null);
        return true;
    }), (): void => {}, true);
}
export function later(): Task<void> {
    return suspend(queue, (): void => {});
}`;

// The runtime itself supplies the suspension of `later`.
export const runtimeSite = site =>
    site.runtime || (site.instance === "app" && site.source === "turn" && site.name === "suspend");

export function targetFiles(project) {
    const maps = [...project.maps];
    const modules = project.modules.map(row => {
        if (
            row.instance !== "app" ||
            row.module !== "turn" ||
            !row.bytes.toString().includes("declare function later(")
        ) {
            return row;
        }
        maps.push(["app", "case:frame", ["driver", "frame.ts"]]);
        return { ...row, text: later, bytes: Buffer.from(later) };
    });
    const libraries = [];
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

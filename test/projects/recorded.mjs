import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { projectOfCommand } from "./command.mjs";

// The names of the language needed an import in 0.2.0. Blanks keep every place, and the released compiler gets the import again.
const bare = text => text.replace(/\bimport (?:type )?\{[^}]*\} from "tsonic\/resources";/g, found => " ".repeat(found.length));

// The programs that a backend keeps with what 0.2.0 did with them. A case that tests the command itself is no project.
export async function recorded(backend) {
    const corpus = join(backend, "test/replay/corpus"), projects = new Map();
    if (!existsSync(corpus)) return projects;
    for (const path of (await readdir(corpus, { recursive: true })).filter(path => path.endsWith(".json")).sort()) {
        const { arguments: words, files, runs } = JSON.parse(await readFile(join(corpus, path), "utf8"));
        const written = Object.fromEntries(Object.entries(files).map(([name, text]) => [name, name.endsWith(".ts") && typeof text === "string" ? bare(text) : text]));
        const project = projectOfCommand(words, written);
        if (project !== null) projects.set("recorded/" + path.slice(0, -5), () => ({ ...project, files, runs }));
    }
    return projects;
}

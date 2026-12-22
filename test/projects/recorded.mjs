import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { projectOfCommand } from "./command.mjs";

// The programs that a backend keeps with what 0.2.0 did with them. A case that tests the command itself is no project.
export async function recorded(backend) {
    const corpus = join(backend, "test/replay/corpus"), projects = new Map();
    if (!existsSync(corpus)) return projects;
    for (const path of (await readdir(corpus, { recursive: true })).filter(path => path.endsWith(".json")).sort()) {
        const { arguments: words, files, runs } = JSON.parse(await readFile(join(corpus, path), "utf8"));
        const project = projectOfCommand(words, files);
        if (project !== null) projects.set("recorded/" + path.slice(0, -5), () => ({ ...project, files, runs }));
    }
    return projects;
}

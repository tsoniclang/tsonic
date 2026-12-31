import { copyFile, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const texts = project => Object.fromEntries(project.files.map(({ path, text }) => [path, text]));

// Writes the output as the command does, beside the providers, and returns the URL of a file of the output.
export async function store(project, providers = {}) {
    await mkdir(resolve(".temp"), { recursive: true });
    const parent = await mkdtemp(resolve(".temp/project-")),
        out = join(parent, "out");
    await mkdir(join(out, "runtime"), { recursive: true });
    for (const [name, text] of Object.entries(providers)) {
        await writeFile(join(parent, name), text);
    }
    for (const { path, text } of project.files) {
        await mkdir(join(out, dirname(path)), { recursive: true });
        await writeFile(join(out, path), text);
    }
    for (const name of project.runtime) {
        await copyFile(resolve("dist/runtime", name), join(out, "runtime", name));
    }
    return name => pathToFileURL(join(out, name)).href;
}

// The folders of the examples, their list, and the way back from a file and line to a page.
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const plain = text => text.replace(/\.md$/, "").replace(/[^\w/]+/g, "_");

export function write(folder, file, text) {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    writeFileSync(join(folder, file), text);
}

// Gives each example its number and its folder `<chapter>/<page>/<example>`.
export function placed(examples) {
    const used = new Set();
    examples.forEach((example, position) => {
        const wanted = plain(example.page) + "/" + plain(example.label).replaceAll("/", "_");
        let folder = wanted;
        for (let i = 2; used.has(folder); i += 1) {
            folder = wanted + "_" + i;
        }
        used.add(folder);
        example.number = position + 1;
        example.folder = folder;
    });
}

// Writes an example below `src` of a project that it shares with others.
export function writeShared(project, example) {
    for (const [file, { code }] of example.sources) {
        write(project, `src/${example.folder}/${file.slice(4)}`, code);
        // Mojo reads a native file as part of a package.
        if (file.endsWith(".mojo")) {
            const parts = ["src", ...example.folder.split("/")];
            parts.forEach((_, i) => write(project, parts.slice(0, i + 1).join("/") + "/__init__.mojo", ""));
        }
    }
}

export function writeOwn(project, example) {
    for (const [file, { code }] of example.sources) {
        write(project, file, code);
    }
}

// Takes an example out of the sources of a project and keeps it readable beside them.
export function takeOut(project, example) {
    const place = join(project, "taken-out", example.folder);
    mkdirSync(dirname(place), { recursive: true });
    renameSync(join(project, "src", example.folder), place);
}

export function writeList(folder, groups) {
    const lines = ["| Number | Page | Folder | File | Expected |", "| ---: | --- | --- | --- | --- |"];
    const cell = text => text.replaceAll("|", "\\|").replaceAll("\n", " ");
    for (const [name, examples] of Object.entries(groups)) {
        for (const { number, page, line, folder, file, expects, commands } of examples) {
            const place = name === "projects" ? `projects/${folder}` : `${name}/src/${folder}`;
            const expected = expects ? expects.text : commands.join("; ");
            const shown = file?.slice(4) ?? "";
            lines.push(`| ${number} | ${page}:${line} | ${place} | ${shown} | ${cell(expected)} |`);
        }
    }
    writeFileSync(join(folder, "examples.md"), lines.join("\n") + "\n");
}

// The line of the page for a line of a file of the example.
export function pageLine(example, file, row) {
    return example.sources.get(file).line + Number(row);
}

// Finds the example and file of a path such as `src/basics/arithmetic/limit/limit.ts`.
export function ownerOf(path, examples) {
    for (const example of examples) {
        const start = `src/${example.folder}/`;
        if (path.startsWith(start) && example.sources.has("src/" + path.slice(start.length))) {
            return { example, file: "src/" + path.slice(start.length) };
        }
    }
    return null;
}

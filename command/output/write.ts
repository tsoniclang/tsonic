// Writes the output of a build. The folder is complete or unchanged.
import { RmOptions, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync, MakeDirectoryOptions } from "node:fs";
import { dirname, join } from "node:path";
import { CopiedFile, Output, marker } from "./output";

// Whether a build can replace what is there. This is the only place that decides what of an older output stays: nothing.
export function replaceable(folder: string): boolean {
    return !existsSync(folder) || existsSync(join(folder, marker)) || readdirSync(folder).count === 0;
}

function makeFolder(path: string): void {
    let options = new MakeDirectoryOptions();
    options.recursive = true;
    mkdirSync(path, options);
}

function remove(path: string): void {
    let options = new RmOptions();
    options.recursive = true;
    options.force = true;
    rmSync(path, options);
}

function fill(folder: string, output: Output, program: string): void {
    writeFileSync(join(folder, marker), `${program}\n`);
    for (const entry of output.files) {
        const path = join(folder, entry.key);
        makeFolder(dirname(path));
        if (is<string>(entry.value)) writeFileSync(path, entry.value);
        else if (is<CopiedFile>(entry.value)) copyFileSync(entry.value.from, path);
        else writeFileSync(path, entry.value);
    }
}

// Puts the new folder in the place of the old one. If that fails, the old one is back.
function exchange(folder: string, made: string): void {
    const old = `${made}.old`;
    renameSync(folder, old);
    try {
        renameSync(made, folder);
    } catch (error) {
        renameSync(old, folder);
        throw new Error(error.message);
    }
    remove(old);
}

export function writeOutput(folder: string, output: Output, program: string): void {
    makeFolder(dirname(folder));
    const made = mkdtempSync(`${folder}.tmp-`);
    try {
        fill(made, output, program);
        if (existsSync(folder)) exchange(folder, made);
        else renameSync(made, folder);
    } catch (error) {
        remove(made);
        throw new Error(error.message);
    }
}

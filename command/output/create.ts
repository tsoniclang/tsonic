// The files of a new package.
import { MakeDirectoryOptions, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { NewFile, Target } from "../target";
import { defaultOutput, settingsName } from "../settings/package";

const mainText = "export function main(): void {\n}\n";

// What was written, and what was there already.
export class Created {
    written: string[];
    kept: string[];

    constructor() {
        this.written = [];
        this.kept = [];
    }
}

function write(folder: string, name: string, text: string): void {
    const path = join(folder, name);
    let options = new MakeDirectoryOptions();
    options.recursive = true;
    mkdirSync(dirname(path), options);
    writeFileSync(path, text);
}

function settingsText(target: string, library: string | null): string {
    const first = library === null ? "\"main\": \"src/main.ts\"" : `"name": "${library}"`;
    return `{\n    ${first},\n    "targets": ["${target}"]\n}\n`;
}

// Whether a name can stand in the settings and in the files of every platform as it is.
export function plainName(name: string): boolean {
    for (const code of name) {
        const letter = (code >= "a".code && code <= "z".code) || (code >= "A".code && code <= "Z".code);
        const digit = code >= "0".code && code <= "9".code;
        if (!letter && !digit && !"-_.:/@".contains(string.fromCode(code) ?? " ")) return false;
    }
    return !name.isEmpty;
}

// A new package. If its source exists, nothing is written. The files of the target stay as they are, because a package
// manager has made one before it could install the command.
export function newPackage<T extends Target>(folder: string, target: T, library: string | null): Created {
    let result = new Created();
    const files = target.created(folder, library !== null, defaultOutput(target.name()));
    const source = library === null ? "src/main.ts" : "src/index.ts";
    if (existsSync(join(folder, source))) {
        result.kept.add(source);
        return move(result);
    }
    write(folder, settingsName, settingsText(target.name(), library));
    write(folder, source, library === null ? mainText : "");
    result.written.add(settingsName);
    result.written.add(source);
    writeAll(result, folder, files);
    return move(result);
}

// The files of a target for a package that exists. Those that are there stay as they are.
export function newTarget<T extends Target>(folder: string, target: T, library: boolean, output: string): Created {
    let result = new Created();
    writeAll(result, folder, target.created(folder, library, output));
    return move(result);
}

function writeAll(result: mut<Created>, folder: string, files: NewFile[]): void {
    for (const file of files) {
        if (existsSync(join(folder, file.path))) {
            result.kept.add(file.path);
            continue;
        }
        write(folder, file.path, file.text);
        result.written.add(file.path);
    }
}

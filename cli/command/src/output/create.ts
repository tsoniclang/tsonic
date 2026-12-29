// The files of a new package.
import { MakeDirectoryOptions, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { libraryIn } from "../package/libraries";
import type { Target } from "../target";
import { Findings } from "./finding";
import { quoted } from "./json";
import { settingsName } from "../settings/package";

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
    const first = library === null ? '"main": "src/main.ts"' : `"name": "${library}"`;
    return `{\n    ${first},\n    "targets": ["${target}"]\n}\n`;
}

function pathRow(pattern: string, base: string, index: boolean): string {
    const types = index ? "index.d.ts" : "*";
    const source = index ? "index.ts" : "*";
    return `${quoted(pattern)}: [${quoted(base + "/types/" + types)}, ${quoted(base + "/src/" + source)}]`;
}

// Use the project's direct installations, including links and hoisted dependencies.
function paths<T extends Target>(folder: string, target: T): string {
    let names: string[] = [];
    let places = new Map<string, string>();
    for (const row of target.installed(folder, true)) {
        let findings = new Findings();
        const library = libraryIn(row.instance, row.folder, target.name(), findings);
        if (library === null || !findings.none() || !library.settings.isFor(target.name())) {
            continue;
        }
        const name = library.settings.uses.name;
        if (name === null) {
            continue;
        }
        if (places.has(name)) {
            places.set(name, "");
            continue;
        }
        const path = row.paths.count === 0 ? row.folder : row.paths[0];
        const place = relative(folder, path).replaceAll("\\", "/");
        places.set(name, place.startsWith("../") ? place : "./" + place);
        names.add(name);
    }
    let rows: string[] = [];
    for (const name of names) {
        const base = places[name];
        if (base.isEmpty) {
            continue;
        }
        if (name.endsWith(":")) {
            rows.add(pathRow(name + "*", base, false));
        } else {
            rows.add(pathRow(name, base, true));
            rows.add(pathRow(name + "/*", base, false));
        }
    }
    rows.add(pathRow("*", "./node_modules/*", true));
    return rows.join(",\n            ");
}

function editor<T extends Target>(result: mut<Created>, folder: string, target: T): void {
    const path = "tsconfig.json";
    if (existsSync(join(folder, path))) {
        result.kept.add(path);
        return;
    }
    write(
        folder,
        path,
        `{
    "compilerOptions": {
        "module": "esnext",
        "target": "esnext",
        "moduleResolution": "bundler",
        "moduleDetection": "force",
        "noLib": true,
        "useUnknownInCatchVariables": false,
        "types": ["tsonic"],
        "paths": {
            ${paths(folder, target)}
        },
        "moduleSuffixes": [".${target.name()}", ""],
        "allowImportingTsExtensions": true,
        "noEmit": true
    },
    "include": ["src"]
}
`,
    );
    result.written.add(path);
}

// A new package. If the source exists, write nothing.
export function newPackage<T extends Target>(folder: string, target: T, library: string | null): Created {
    let result = new Created();
    const source = library === null ? "src/main.ts" : "src/index.ts";
    if (existsSync(join(folder, source))) {
        result.kept.add(source);
        return move(result);
    }
    write(folder, settingsName, settingsText(target.name(), library));
    write(folder, source, library === null ? mainText : "");
    result.written.add(settingsName);
    result.written.add(source);
    editor(result, folder, target);
    return move(result);
}

export function newTarget<T extends Target>(folder: string, target: T): Created {
    let result = new Created();
    editor(result, folder, target);
    return move(result);
}

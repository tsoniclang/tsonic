// The files of a new package.
import { MakeDirectoryOptions, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join as joinPath, relative } from "node:path";
import { libraryIn } from "../package/libraries";
import { commonPackage, dependsOn } from "../package/npm";
import type { Target } from "../target";
import { Findings } from "./finding";
import { quoted } from "./json";
import { settingsName } from "../settings/package";

const mainText = "export function main(): void {\n}\n";

// What was written, and what was there already.
export class Created {
    written: string[];
    kept: string[];
    // The new settings use the common library, and package.json does not name it.
    lacksCommon: boolean;

    constructor() {
        this.written = [];
        this.kept = [];
        this.lacksCommon = false;
    }
}

function write(folder: string, name: string, text: string): void {
    const path = joinPath(folder, name);
    let options = new MakeDirectoryOptions();
    options.recursive = true;
    mkdirSync(dirname(path), options);
    writeFileSync(path, text);
}

function settingsText(target: string, library: string | null): string {
    const first = library === null ? '"main": "src/main.ts"' : `"name": "${library}"`;
    return `{
    ${first},
    "targets": ["${target}"],
    "autoImport": ["lang:defaults", "common:prelude"],
    "slash": { "module": "common:pattern", "export": "literal" }
}
`;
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
        if (places.containsKey(name)) {
            places.set(name, "");
            continue;
        }
        const path = row.paths.len() === 0 ? row.folder : row.paths[0];
        const place = relative(folder, path).replaceAll("\\", "/");
        places.set(name, place.startsWith("../") ? place : "./" + place);
        names.push(name);
    }
    let rows: string[] = [];
    for (const name of names) {
        const base = places[name];
        if (base.isEmpty()) {
            continue;
        }
        if (name.endsWith(":")) {
            rows.push(pathRow(name + "*", base, false));
        } else {
            rows.push(pathRow(name, base, true));
            rows.push(pathRow(name + "/*", base, false));
        }
    }
    rows.push(pathRow("*", "./node_modules/*", true));
    return rows.join(",\n            ");
}

function editor<T extends Target>(result: mut<Created>, folder: string, target: T): void {
    const path = "tsconfig.json";
    if (existsSync(joinPath(folder, path))) {
        result.kept.push(path);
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
    result.written.push(path);
}

// A new package. If the source exists, write nothing.
export function newPackage<T extends Target>(folder: string, target: T, library: string | null): Created {
    let result = new Created();
    const source = library === null ? "src/main.ts" : "src/index.ts";
    if (existsSync(joinPath(folder, source))) {
        result.kept.push(source);
        return move(result);
    }
    write(folder, settingsName, settingsText(target.name(), library));
    write(folder, source, library === null ? mainText : "");
    result.written.push(settingsName);
    result.written.push(source);
    result.lacksCommon = !dependsOn(folder, commonPackage);
    editor(result, folder, target);
    return move(result);
}

export function newTarget<T extends Target>(folder: string, target: T): Created {
    let result = new Created();
    editor(result, folder, target);
    return move(result);
}

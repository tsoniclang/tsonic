// The files of a new package.
import { MakeDirectoryOptions, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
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
    const first = library === null ? "\"main\": \"src/main.ts\"" : `"name": "${library}"`;
    return `{\n    ${first},\n    "targets": ["${target}"]\n}\n`;
}

function editor(result: mut<Created>, folder: string, target: string, provider: string): void {
    const path = "tsconfig.json";
    if (existsSync(join(folder, path))) {
        result.kept.add(path);
        return;
    }
    write(folder, path, `{
    "compilerOptions": {
        "module": "esnext",
        "target": "esnext",
        "moduleResolution": "bundler",
        "moduleDetection": "force",
        "noLib": true,
        "useUnknownInCatchVariables": false,
        "types": ["tsonic"],
        "paths": {
            "node:*": ["./node_modules/@tsonic/node-${provider}/types/*"],
            "js:*": ["./node_modules/@tsonic/globals-${provider}/types/*"],
            "gpu:*": ["./node_modules/@tsonic/gpu/types/*"],
            "@tsonic/json/*": ["./node_modules/@tsonic/json/types/*"],
            "*": ["./node_modules/*/types/index.d.ts", "./node_modules/*/src/index.ts"]
        },
        "moduleSuffixes": [".${target}", ""],
        "allowImportingTsExtensions": true,
        "noEmit": true
    },
    "include": ["src"]
}
`);
    result.written.add(path);
}

// A new package. If the source exists, write nothing.
export function newPackage(folder: string, target: string, provider: string, library: string | null): Created {
    let result = new Created();
    const source = library === null ? "src/main.ts" : "src/index.ts";
    if (existsSync(join(folder, source))) {
        result.kept.add(source);
        return move(result);
    }
    write(folder, settingsName, settingsText(target, library));
    write(folder, source, library === null ? mainText : "");
    result.written.add(settingsName);
    result.written.add(source);
    editor(result, folder, target, provider);
    return move(result);
}

export function newTarget(folder: string, target: string, provider: string): Created {
    let result = new Created();
    editor(result, folder, target, provider);
    return move(result);
}

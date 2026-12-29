// Reads files. All of them together have a limit.
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { cwd } from "node:process";
import { FileText, Findings } from "../output/finding";
import { forward } from "../settings/paths";

export const mostBytes: uint32 = 67_108_864;
// A file of settings has at most 1 MiB.
const mostSettings: int64 = 1_048_576;

export function isFile(path: string): boolean {
    return existsSync(path) && statSync(path).isFile();
}
export function isFolder(path: string): boolean {
    return existsSync(path) && statSync(path).isDirectory();
}

// The path of a file in messages, from the folder of the command.
export function shown(path: string): string {
    const short = relative(cwd(), path);
    return short.isEmpty() ? "." : forward(short);
}

// The real path of a folder that need not exist yet.
export function realFolder(path: string): string {
    if (existsSync(path)) {
        return realpathSync(path);
    }
    const above = dirname(path);
    return above === path ? path : join(realFolder(above), basename(path));
}

export class Sources {
    private left: int64;
    private saved: Map<string, uint8[]>;
    // The paths of everything that was read.
    files: string[];

    constructor() {
        this.saved = new Map<string, uint8[]>();
        this.left = int64(mostBytes);
        this.files = [];
    }

    // Read and charge a library file once. The project receives exactly the bytes that supplied its imports.
    preview(this: mut<Sources>, path: string, findings: mut<Findings>): uint8[] | null {
        const bytes = this.bytes(path, findings);
        if (bytes === null) {
            return null;
        }
        let copy: uint8[] = [];
        for (let i: uint32 = 0; i < bytes.len(); i += 1) {
            copy.push(bytes[i]);
        }
        this.saved.set(path, move(bytes));
        return move(copy);
    }

    // The content of a source. `null` if the limit is reached.
    bytes(this: mut<Sources>, path: string, findings: mut<Findings>): uint8[] | null {
        const saved = this.saved.remove(path);
        if (saved !== null) {
            return move(saved);
        }
        const size = statSync(path).size;
        if (size > this.left) {
            findings.add(shown(path), "FILE03", "With this file the sources have more than 64 MiB.");
            return null;
        }
        this.files.push(path);
        const content = readFileSync(path);
        this.left -= int64(content.len());
        return move(content);
    }

    // The text of a file of settings.
    text(this: mut<Sources>, path: string, findings: mut<Findings>): FileText | null {
        const name = shown(path);
        if (statSync(path).size > mostSettings) {
            findings.add(name, "SET01", "A file of settings has at most 1 MiB.");
            return null;
        }
        this.files.push(path);
        const text = fromBytes(readFileSync(path));
        if (text === null) {
            findings.add(name, "SET01", "The file is no text in UTF-8.");
            return null;
        }
        return new FileText(name, text);
    }
}

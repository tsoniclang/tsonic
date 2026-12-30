// The store of inspected native packages. A reader supplies the question, the inputs and the content of an entry.
// Design: Shared HLD, writers.md, "Reusing native inspection documents".
import {
    MakeDirectoryOptions,
    RmOptions,
    appendFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    renameSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { dirname, join as joinPath } from "node:path";
import { fromBytes, toBytes } from "common:text";
import { Place, removeUnused, storeOf } from "./place";

// An entry of another format is not used and is replaced.
const format = "tsonic inspection 1";

/** What the store asks of the computer. The host of each target supplies it. */
export interface Files {
    /** The state of each path. Empty if the state proves nothing, because the last change is too recent. */
    states(paths: string[]): string[];
    /** The digest of the contents of each path. An absent path has an answer of its own. */
    digests(paths: string[]): string[];
    digest(data: uint8[]): string;
    variable(name: string): string | null;
}

/** The inputs of an entry with their contents at one moment. */
export class Inputs {
    readonly paths: string[];
    readonly digests: string[];
    readonly states: string[];
    readonly variables: string[];
    readonly values: string[];

    constructor(
        paths: owned<string[]>,
        digests: owned<string[]>,
        states: owned<string[]>,
        variables: owned<string[]>,
        values: owned<string[]>,
    ) {
        this.paths = move(paths);
        this.digests = move(digests);
        this.states = move(states);
        this.variables = move(variables);
        this.values = move(values);
    }

    /** Whether the contents are the same. The state can differ. */
    same(other: Inputs): boolean {
        return equal(this.digests, other.digests) && equal(this.values, other.values);
    }

    /** One line for each input. Null if a name cannot stand in a line. */
    text(): string | null {
        let lines: string[] = [];
        for (let i: uint32 = 0; i < this.paths.len(); i += 1) {
            lines.push("file\t" + this.digests[i] + "\t" + this.states[i] + "\t" + this.paths[i]);
        }
        for (let i: uint32 = 0; i < this.variables.len(); i += 1) {
            lines.push("variable\t" + this.values[i] + "\t\t" + this.variables[i]);
        }
        for (const line of lines) {
            if (line.contains("\n") || line.split("\t").len() !== 4) {
                return null;
            }
        }
        return lines.join("\n");
    }
}

function equal(left: string[], right: string[]): boolean {
    if (left.len() !== right.len()) {
        return false;
    }
    for (let i: uint32 = 0; i < left.len(); i += 1) {
        if (left[i] !== right[i]) {
            return false;
        }
    }
    return true;
}

function kept(lines: string[], first: uint32): Inputs | null {
    let paths: string[] = [];
    let digests: string[] = [];
    let states: string[] = [];
    let variables: string[] = [];
    let values: string[] = [];
    for (let i = first; i < lines.len(); i += 1) {
        const parts = lines[i].split("\t");
        if (parts.len() !== 4) {
            return null;
        }
        if (parts[0] === "file") {
            digests.push(parts[1]);
            states.push(parts[2]);
            paths.push(parts[3]);
        } else {
            values.push(parts[1]);
            variables.push(parts[3]);
        }
    }
    return new Inputs(move(paths), move(digests), move(states), move(variables), move(values));
}

export class Store {
    private readonly files: Files;
    private readonly folder: string | null;

    /** The store for a project folder. Without a place for it every question is a miss. */
    constructor(files: owned<Files>, project: string) {
        this.files = move(files);
        this.folder = storeOf(project);
    }

    private entry(place: Place): string | null {
        const folder = this.folder;
        return folder === null || !place.valid()
            ? null
            : joinPath(folder, place.target, place.name, place.version, place.variant);
    }

    digest(text: string): string {
        return this.files.digest(toBytes(text));
    }

    private value(name: string): string {
        const value = this.files.variable(name);
        return value === null ? "absent" : this.digest(value);
    }

    /** The contents of the inputs now. */
    record(paths: string[], variables: string[]): Inputs {
        let values: string[] = [];
        for (const name of variables) {
            values.push(this.value(name));
        }
        const states = this.files.states(paths);
        return new Inputs([...paths], this.files.digests(paths), move(states), [...variables], move(values));
    }

    // A file in the kept state has the kept contents. Of the others the contents are compared.
    private applies(known: Inputs): boolean {
        const states = this.files.states(known.paths);
        let changed: string[] = [];
        let expected: string[] = [];
        for (let i: uint32 = 0; i < states.len(); i += 1) {
            if (states[i].isEmpty() || states[i] !== known.states[i]) {
                changed.push(known.paths[i]);
                expected.push(known.digests[i]);
            }
        }
        for (let i: uint32 = 0; i < known.variables.len(); i += 1) {
            if (this.value(known.variables[i]) !== known.values[i]) {
                return false;
            }
        }
        return changed.len() === 0 || equal(this.files.digests(changed), expected);
    }

    /** The content for a question. Null if there is no whole entry, or if one of its inputs has changed. */
    find(place: Place, question: string): uint8[] | null {
        const path = this.entry(place);
        if (path === null || !existsSync(path)) {
            return null;
        }
        try {
            return this.read(path, question);
        } catch (error) {
            return null;
        }
    }

    // The head has the format, the question, the length and the digest of the content, then the inputs. An empty line ends it.
    private read(path: string, question: string): uint8[] | null {
        const data = readFileSync(path);
        let end: uint32 = 1;
        while (end < data.len() && !(data[end - 1] === 10 && data[end] === 10)) {
            end += 1;
        }
        const head = end < data.len() ? fromBytes(data.slice(0, end - 1)) : null;
        if (head === null) {
            return null;
        }
        const lines = head.split("\n");
        const content = [...data.slice(end + 1)];
        if (
            lines.len() < 4 ||
            lines[0] !== format ||
            lines[1] !== this.digest(question) ||
            lines[2] !== `${content.len()}` ||
            lines[3] !== this.files.digest(content)
        ) {
            return null;
        }
        const known = kept(lines, 4);
        return known !== null && this.applies(known) ? move(content) : null;
    }

    /** Publishes an entry in one step and removes the versions that are not in use. A store that cannot be written is no failure. */
    keep(place: Place, question: string, inputs: Inputs, used: string[], content: uint8[]): void {
        const path = this.entry(place);
        const rows = inputs.text();
        if (path === null || rows === null) {
            return;
        }
        const head = [format, this.digest(question), `${content.len()}`, this.files.digest(content), rows];
        try {
            let options = new MakeDirectoryOptions();
            options.recursive = true;
            mkdirSync(dirname(path), options);
            publish(path, head.join("\n") + "\n\n", content);
            removeUnused(dirname(dirname(path)), used);
        } catch (error) {
            return;
        }
    }
}

// A reader sees the whole entry or none, also if two commands write it.
function publish(path: string, head: string, content: uint8[]): void {
    const work = mkdtempSync(joinPath(dirname(path), "new-"));
    const made = joinPath(work, "entry");
    try {
        writeFileSync(made, head);
        appendFileSync(made, content);
        renameSync(made, path);
    } finally {
        let options = new RmOptions();
        options.recursive = true;
        options.force = true;
        rmSync(work, options);
    }
}

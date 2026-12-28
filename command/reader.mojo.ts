// The command on a Mojo host. Files stay local. One process reads the JavaScript types (LLD 07).
import { InputBytes } from "@platform/input";
import { input as bytes } from "@mojo/bytes";
import { jsonOf, ListValue, ObjectValue, TextValue, Value, WordValue } from "@command/package/metadata";
import { existsSync, realpathSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { quoted } from "@command/output/json";

export function input(content: owned<uint8[]>): InputBytes { return bytes(move(content)); }
export declare function program(): string;
export declare function runtime(): string;
declare function exchange(file: string, request: string): string;

// encodeURI on a relative file path, with question and fragment markers escaped.
function escaped(path: string): string {
    const digits = "0123456789ABCDEF";
    let result: string[] = [];
    for (const b of path.toBytes()) {
        const code = uint32(b);
        const part = string.fromCode(code) ?? "";
        if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122) || (code >= 48 && code <= 57)
            || ";/,:@&=+$-_.!~*'()".contains(part)) result.add(part);
        else {
            result.add("%");
            const first = digits.at16(code / 16) ?? digits.start;
            const second = digits.at16(code % 16) ?? digits.start;
            result.add(string.fromCode(first.code ?? 0) ?? "");
            result.add(string.fromCode(second.code ?? 0) ?? "");
        }
    }
    return result.join("");
}

export function pathTo(folder: string, path: string): string {
    let parent = folder;
    while (!existsSync(parent)) {
        const up = dirname(parent);
        if (parent === up) throw new Error("Missing folder " + folder);
        parent = up;
    }
    const real = join(realpathSync(parent), relative(parent, folder));
    const url = escaped(relative(real, realpathSync(path)).replaceAll("\\", "/"));
    return url.startsWith("../") ? url : "./" + url;
}

function answer(file: string, request: string): ObjectValue {
    const result = jsonOf(exchange(file, request));
    const problem = result.text("error");
    if (!problem.isEmpty) throw new Error(file + ": " + problem);
    return move(result);
}

function texts(result: ObjectValue, field: string): string[] {
    let names: string[] = [];
    for (const row of result.list(field)) {
        if (!is<TextValue>(row)) throw new Error("Expected text in " + field);
        names.add(row.text);
    }
    return move(names);
}

export type Exported = { names: string[], files: string[] };

export function exported(path: string): Exported {
    const result = answer(path, '["exported",' + quoted(path) + ']');
    return { names: texts(result, "names"), files: texts(result, "files") };
}

export function named(folder: string, paths: string[]): string[] {
    if (paths.count === 0) return [];
    let parts: string[] = [];
    for (const path of paths) parts.add(quoted(path));
    return texts(answer(paths[0], '["named",' + quoted(folder) + ',[' + parts.join(",") + ']]'), "names");
}

export class Reader {
    private pending: string[];
    private first: string;
    private response: ObjectValue | null;
    private at: uint32;

    constructor() {
        this.pending = [];
        this.first = "";
        this.response = null;
        this.at = 0;
    }

    use(this: mut<Reader>, instance: string, folder: string, name: string, source: string | null): void {
        if (this.first.isEmpty) this.first = name + " in " + folder;
        this.pending.add('["use",' + quoted(instance) + "," + quoted(folder) + "," + quoted(name) + ","
            + (source === null ? "null" : quoted(source)) + "]");
    }

    name(this: mut<Reader>, name: string): void { this.pending.add('["name",' + quoted(name) + "]"); }
    member(this: mut<Reader>, name: string): void { this.pending.add('["member",' + quoted(name) + "]"); }

    bind(this: mut<Reader>, id: string, root: string, folder: string, specifier: string, name: string, shape: string): void {
        if (this.first.isEmpty) this.first = specifier + " in " + folder;
        this.pending.add('["bind",' + quoted(id) + "," + quoted(root) + "," + quoted(folder) + "," + quoted(specifier)
            + "," + quoted(name) + "," + quoted(shape) + "]");
    }

    site(this: mut<Reader>, id: string, instance: string, module: string, name: string): void {
        if (this.first.isEmpty) return;
        this.pending.add('["site",' + quoted(id) + "," + quoted(instance) + "," + quoted(module) + "," + quoted(name) + "]");
    }

    private request(this: mut<Reader>, kind: string, folder: string): void {
        if (this.first.isEmpty) return;
        const request = "[" + quoted(kind) + "," + quoted(folder) + ",[" + this.pending.join(",") + "]]";
        this.response = answer(this.first, request);
        this.pending = [];
        this.at = 0;
    }

    read(this: mut<Reader>, folder: string): void { this.request("read", folder); }
    link(this: mut<Reader>, folder: string): void { this.request("link", folder); }

    next(this: mut<Reader>): boolean {
        const response: borrow<ObjectValue | null> = this.response;
        if (response === null || this.at >= response.list("steps").count) return false;
        this.at += 1;
        return true;
    }

    private value(position: uint32): borrow<Value, this> {
        const response: borrow<ObjectValue | null> = this.response;
        if (response === null) throw new Error("The JavaScript reader has no answer");
        const step: borrow<Value> = response.list("steps")[this.at - 1];
        if (!is<ListValue>(step)) throw new Error("Expected a JavaScript reader step");
        return step.items[position];
    }

    private stringAt(position: uint32): string {
        const value: borrow<Value> = this.value(position);
        if (!is<TextValue>(value)) throw new Error("Expected a text in a JavaScript reader step");
        return value.text;
    }

    word(): string { return this.stringAt(0); }
    text(position: uint32): string { return this.stringAt(position + 1); }

    maybe(position: uint32): string | null {
        return this.form(position) === "null" ? null : this.text(position);
    }

    number(position: uint32): float64 {
        const value: borrow<Value> = this.value(position + 1);
        if (is<WordValue>(value)) {
            const number = float64.parse(value.text);
            if (number !== null) return number;
        }
        throw new Error("Expected a number in a JavaScript reader step");
    }

    truth(position: uint32): boolean {
        const value: borrow<Value> = this.value(position + 1);
        if (is<WordValue>(value) && (value.text === "true" || value.text === "false")) return value.text === "true";
        throw new Error("Expected a boolean in a JavaScript reader step");
    }

    form(position: uint32): string {
        const value: borrow<Value> = this.value(position + 1);
        if (is<TextValue>(value)) return "text";
        if (!is<WordValue>(value)) throw new Error("Expected a simple value in a JavaScript reader step");
        if (value.text === "null") return "null";
        return value.text === "true" || value.text === "false" ? "truth" : "number";
    }
}

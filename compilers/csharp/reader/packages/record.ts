import type { ImplicitlyCopyable } from "@platform/core";
import { assets } from "./assets";
import { framework, referenceVersion, targetFramework, type Project } from "./sdk";

export class Reference implements ImplicitlyCopyable {
    readonly path: string;
    readonly origin: string;
    readonly role: string;
    constructor(path: string, origin: string, role: string) {
        this.path = path;
        this.origin = origin;
        this.role = role;
    }
}

export class Inputs {
    files: Reference[];
    projects: Map<string, string>;
    readonly project: string;
    readonly manifest: string;
    readonly trusted: uint32;
    constructor(sdk: Project, project: string) {
        this.project = project;
        this.files = [];
        const pack = "pack/Microsoft.NETCore.App.Ref/" + referenceVersion;
        for (const path of framework(sdk.root)) {
            this.files.push(new Reference(path, pack, "compile"));
        }
        this.trusted = this.files.len();
        this.projects = new Map<string, string>();
        const rows = assets(project, targetFramework, sdk.evaluation);
        this.manifest = rows[0];
        if (!current(rows)) {
            throw new Error(
                "Stale " + this.manifest + ". Run dotnet restore '" + project.replaceAll("'", "'\\''") + "'",
            );
        }
        for (let i: uint32 = 1; i < rows.len(); i += 3) {
            const path = rows[i + 2];
            const role = rows[i];
            if (role === "project") {
                this.projects.set(path, "project/" + rows[i + 1]);
            }
            if (role === "compile" || role === "runtime") {
                this.files.push(new Reference(path, "package/" + rows[i + 1], role));
            }
        }
    }
    missing(path: string): string {
        if (this.projects.containsKey(path)) {
            return "";
        }
        return "Run dotnet add reference '" + path.replaceAll("'", "'\\''") + "' and dotnet restore";
    }
}

// NuGet stores a bare version as an inclusive lower bound and pads numeric
// components. Compare requirements, never the resolved version of a DLL.
function version(value: string): string {
    if (value.isEmpty() || value.contains("*")) {
        return value;
    }
    const parts = value.split("+")[0].split("-");
    let numbers = parts[0].split(".");
    for (let i: uint32 = 0; i < numbers.len(); i += 1) {
        const number = parseUint32(numbers[i]);
        if (number !== null) {
            numbers[i] = `${number}`;
        }
    }
    while (numbers.len() < 3) {
        numbers.push("0");
    }
    if (numbers.len() === 4 && numbers[3] === "0") {
        numbers.pop();
    }
    let result = numbers.join(".");
    for (let i: uint32 = 1; i < parts.len(); i += 1) {
        result += "-" + parts[i];
    }
    return result;
}

function requirement(value: string): string {
    const text = value.replaceAll(" ", "").toLowercase();
    if (text.isEmpty()) {
        return "(,)";
    }
    if (!text.startsWith("[") && !text.startsWith("(")) {
        return "[" + version(text) + ",)";
    }
    const ends = text
        .slice(text.next(text.start()) ?? text.end(), text.previous(text.end()) ?? text.start())
        .split(",");
    const low = version(ends[0]);
    if (ends.len() === 1) {
        return "[" + low + "," + low + "]";
    }
    return (text.startsWith("[") ? "[" : "(") + low + "," + version(ends[1]) + (text.endsWith("]") ? "]" : ")");
}

function current(rows: string[]): boolean {
    let central = new Map<string, string>();
    let required = new Map<string, string>();
    let restored = new Map<string, string>();
    for (let i: uint32 = 1; i < rows.len(); i += 3) {
        const name = rows[i + 1].toLowercase();
        const value = rows[i + 2];
        if (rows[i] === "central") {
            central.set(name, value);
        }
        if (rows[i] === "required") {
            required.set(name, value.isEmpty() ? (central.get(name) ?? "") : value);
        }
        if (rows[i] === "restored") {
            restored.set(name, value);
        }
    }
    if (required.len() !== restored.len()) {
        return false;
    }
    for (const item of required) {
        const actual = restored.get(item.key);
        if (actual === null || requirement(item.value) !== requirement(actual)) {
            return false;
        }
    }
    return true;
}

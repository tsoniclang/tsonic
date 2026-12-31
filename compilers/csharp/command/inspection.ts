// The report about the C# sources of the projects: from the store beside the installed packages, else from the inspector.
// Design: part 7 section 4, and "Reusing native inspection documents" of the shared writers.md.
import { dirname, join as joinPath } from "node:path";
import { isFile } from "@command/package/sources";
import { Place } from "@command/store/place";
import { Files, Store } from "@command/store/store";
import { image, inspectFields } from "../reader/packages/assets";
import { content } from "../reader/packages/digest";
import { sdkVersion } from "../reader/packages/sdk";

const largest: uint32 = 1073741824;

// The contents decide alone, so no state is kept.
class Computer implements Files {
    constructor() {}

    states(paths: string[]): string[] {
        let result: string[] = [];
        for (const path of paths) {
            result.push("");
        }
        return move(result);
    }
    digests(paths: string[]): string[] {
        let result: string[] = [];
        for (const path of paths) {
            result.push(isFile(path) ? content(image(path, largest)) : "absent");
        }
        return move(result);
    }
    digest(data: uint8[]): string {
        return content(data);
    }
    variable(name: string): string | null {
        return null;
    }
}

/**
 * What the inspector says about a request. The request has the evaluated projects and names all files that the inspector
 * reads. The files are its inputs, with the compiler that the inspector uses. Fails with the errors in the sources.
 */
export function sourceReport(project: string, tools: string, tool: string, request: string, files: string[]): string[] {
    let store = new Store(new Computer(), dirname(project));
    const question = ["C# sources", tools, tool, request].join("\n");
    const place = new Place("csharp", "sources", sdkVersion, store.digest(project));
    const found = store.find(place, question);
    const text = found === null ? null : fromBytes(found);
    if (text !== null) {
        return text.split("\n");
    }
    let paths: string[] = [tool];
    for (const name of ["Microsoft.CodeAnalysis.dll", "Microsoft.CodeAnalysis.CSharp.dll", "csc.deps.json"]) {
        paths.push(joinPath(tools, "Roslyn/bincore", name));
    }
    for (const file of files) {
        paths.push(file);
    }
    const before = store.record(paths, []);
    const lines = inspectFields(tools, "--sources", tool, [], [request]);
    if (lines.len() !== 0 && lines[0] === "error") {
        throw new Error(lines.join("\n"));
    }
    const after = store.record(paths, []);
    if (before.same(after)) {
        store.keep(place, question, after, [sdkVersion], lines.join("\n").toBytes());
    }
    return move(lines);
}

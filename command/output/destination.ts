// Whether the folder of the output can be replaced. Nothing is changed here.
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { realFolder, shown } from "../package/sources";
import { Plan } from "../project/plan";
import { forward, holds } from "../settings/paths";
import { LinkedFolder, Output, marker } from "./output";

// The folders beside the output while it is written.
export function newFolder(output: string): string { return `${output}.new`; }
export function oldFolder(output: string): string { return `${output}.old`; }

// The target on the first line, so that no other target replaces the folder.
export function markerText(target: string, program: string): string { return `${target}\n${program}\n`; }

function has(names: string[], name: string): boolean {
    for (const other of names) if (other === name) return true;
    return false;
}

// Whether something is at a path itself. A link that leads nowhere counts.
export function present(path: string): boolean {
    const folder = dirname(path);
    return existsSync(path) || (existsSync(folder) && has(readdirSync(folder), basename(path)));
}

// Whether a path is an empty folder or the output of a build for the target, and no link to one.
export function ours(path: string, target: string): boolean {
    if (!lstatSync(path).isDirectory()) return false;
    if (readdirSync(path).count === 0) return true;
    const mark = join(path, marker);
    if (!present(mark)) return false;
    const found = lstatSync(mark);
    if (!found.isFile() || found.size > 4096) return false;
    const text = string.fromBytes(readFileSync(mark));
    return text !== null && text.startsWith(`${target}\n`);
}

// The real path of the folder that a link means.
export function linked(plan: Plan, link: LinkedFolder): string { return realpathSync(plan.nativeFolder(link.instance)); }

// The first part of the path that is there and is no folder, or is a link.
function broken(plan: Plan): string | null {
    let path = plan.folder;
    for (const part of forward(relative(plan.folder, plan.output)).split("/")) {
        path = join(path, part);
        if (!present(path)) return null;
        const found = lstatSync(path);
        if (found.isSymbolicLink()) return `${shown(path)} is a link, and nothing is written through a link.`;
        if (!found.isDirectory()) return `${shown(path)} is no folder.`;
    }
    return null;
}

// Something that the build reads must not be in the folder that it replaces, and no link may lead back into it.
function overlap(plan: Plan, output: Output, folders: string[]): string | null {
    const place = forward(realFolder(plan.output));
    for (const folder of folders) {
        if (holds(place, forward(realpathSync(folder)))) return `The package in ${shown(folder)} is in this folder, and the build uses it.`;
    }
    for (const entry of output.files) {
        if (!is<LinkedFolder>(entry.value)) continue;
        const folder = forward(linked(plan, entry.value));
        if (holds(place, folder) || holds(folder, place)) return `This folder and that of the native files, ${shown(folder)}, contain each other.`;
    }
    return null;
}

// Why the output cannot be written, or `null`. `folders` are those of all packages.
export function obstacle(plan: Plan, output: Output, target: string, folders: string[]): string | null {
    const wrong = broken(plan);
    if (wrong !== null) return wrong;
    const made = newFolder(plan.output);
    if (present(made)) return `${shown(made)} is there. Another build writes this output, or one was stopped. If none is running, remove that folder.`;
    const old = oldFolder(plan.output);
    if (present(old)) return `${shown(old)} is there. It is an older output that a build has left. Remove it if it is not needed.`;
    if (present(plan.output) && !ours(plan.output, target)) return `This folder is not the output of a build for ${target}, so it is not replaced.`;
    return overlap(plan, output, folders);
}

// Whether the folder of the output can be replaced. Nothing is changed here.
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { realFolder, shown } from "../package/sources";
import { Plan } from "../project/plan";
import { forward, holds } from "../settings/paths";
import { LinkedFolder, Output, marker } from "./output";

// The folders beside the output while it is written.
export function newFolder(output: string): string {
    return `${output}.new`;
}
export function oldFolder(output: string): string {
    return `${output}.old`;
}

function isNumber(text: string): boolean {
    for (const character of text) {
        if (character < char("0") || character > char("9")) {
            return false;
        }
    }
    return !text.isEmpty();
}

function isWord(text: string): boolean {
    for (const character of text) {
        const code = character.code;
        const letter =
            (code >= char("a").code && code <= char("z").code) || (code >= char("A").code && code <= char("Z").code);
        if (!letter && (code < char("0").code || code > char("9").code) && code !== char("-").code) {
            return false;
        }
    }
    return !text.isEmpty();
}

// Three numbers, and after a `-` one or more words: `0.3.0`, `0.3.0-beta.1`.
function isVersion(text: string): boolean {
    const cut = text.find("-");
    const numbers = cut === null ? text : text.slice(text.start(), cut);
    const parts = numbers.split(".");
    if (parts.len() !== 3) {
        return false;
    }
    for (const part of parts) {
        if (!isNumber(part)) {
            return false;
        }
    }
    if (cut === null) {
        return true;
    }
    for (const word of text.slice(text.after(cut, "-") ?? cut).split(".")) {
        if (!isWord(word)) {
            return false;
        }
    }
    return true;
}

// The name of the program for a target, and its version: `tsonic-js 0.3.0`.
function isProgram(target: string, text: string): boolean {
    const words = text.split(" ");
    return words.len() === 2 && words[0] === `tsonic-${target}` && isVersion(words[1]);
}

// The target on the first line, so that no other target replaces the folder.
export function markerText(target: string, program: string): string {
    if (!isProgram(target, program)) {
        throw new Error(`The target ${target} gave a wrong name for its program: ${program}`);
    }
    return `${target}\n${program}\n`;
}

// Whether a text is a complete marker of a build for the target. The version can be another one.
function marks(text: string, target: string): boolean {
    const lines = text.split("\n");
    return lines.len() === 3 && lines[0] === target && isProgram(target, lines[1]) && lines[2].isEmpty();
}

function has(names: string[], name: string): boolean {
    for (const other of names) {
        if (other === name) {
            return true;
        }
    }
    return false;
}

// Whether something is at a path itself. A link that leads nowhere counts.
export function present(path: string): boolean {
    const folder = dirname(path);
    return existsSync(path) || (existsSync(folder) && has(readdirSync(folder), basename(path)));
}

// Whether a path is an empty folder or the output of a build for the target, and no link to one.
export function ours(path: string, target: string): boolean {
    if (!lstatSync(path).isDirectory()) {
        return false;
    }
    if (readdirSync(path).len() === 0) {
        return true;
    }
    const mark = join(path, marker);
    if (!present(mark)) {
        return false;
    }
    const found = lstatSync(mark);
    if (!found.isFile() || found.size > 4096) {
        return false;
    }
    const text = fromBytes(readFileSync(mark));
    return text !== null && marks(text, target);
}

// The real path of the folder that a link means.
export function linked(plan: Plan, link: LinkedFolder): string {
    return realpathSync(plan.sourceFolder(link.instance));
}

function broken(path: string): string | null {
    const found = lstatSync(path);
    if (found.isSymbolicLink()) {
        return `${shown(path)} is a link, and nothing is written through a link.`;
    }
    if (!found.isDirectory()) {
        return `${shown(path)} is no folder.`;
    }
    return null;
}

export function occupied(made: string): string {
    return `${shown(made)} is there. Wait for any running build to finish. If the path remains, inspect it. Delete it only if it is an unfinished build. Otherwise move it away.`;
}

// The parent must be safe before a build can create its folder. Another build can still move the output.
export function beforeBuild(plan: Plan): string | null {
    let path = plan.folder;
    for (const part of forward(relative(plan.folder, dirname(plan.output))).split("/")) {
        path = join(path, part);
        if (!present(path)) {
            return null;
        }
        const wrong = broken(path);
        if (wrong !== null) {
            return wrong;
        }
    }
    const made = newFolder(plan.output);
    return present(made) ? occupied(made) : null;
}

// The first input that is in the output by its path or by its real path. It would be removed with the older output.
function inputIn(plan: Plan, inputs: Set<string>): string | null {
    if (!present(plan.output)) {
        return null;
    }
    const name = forward(plan.output);
    const place = forward(realpathSync(plan.output));
    for (const path of inputs) {
        if (holds(name, forward(path))) {
            return path;
        }
        const real = realpathSync(path);
        if (holds(place, forward(real))) {
            return real;
        }
    }
    return null;
}

// Something that the build reads must not be in the folder that it replaces, and no link may lead back into it.
function overlap(plan: Plan, output: Output): string | null {
    const inside = inputIn(plan, output.used);
    if (inside !== null) {
        return `${shown(inside)} is in this folder, and the build uses it.`;
    }
    const place = forward(realFolder(plan.output));
    for (const entry of output.files) {
        if (!is<LinkedFolder>(entry.value)) {
            continue;
        }
        const folder = forward(linked(plan, entry.value));
        if (holds(place, folder) || holds(folder, place)) {
            return `This folder and that of the native files, ${shown(folder)}, contain each other.`;
        }
    }
    return null;
}

// Why the output cannot be written, or `null`.
export function obstacle(plan: Plan, output: Output, target: string): string | null {
    const there = present(plan.output);
    if (there) {
        const wrong = broken(plan.output);
        if (wrong !== null) {
            return wrong;
        }
    }
    const old = oldFolder(plan.output);
    if (present(old)) {
        return `${shown(old)} is there. It can be the last complete output, which a build has left, or something else. Look at it and move it away.`;
    }
    if (there && !ours(plan.output, target)) {
        return `This folder is not the output of a build for ${target}, so it is not replaced.`;
    }
    return overlap(plan, output);
}

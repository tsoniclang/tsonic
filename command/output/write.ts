// Writes the output of a build. A folder is only removed if this build has made it or has checked it after it was moved away.
import { MakeDirectoryOptions, RmOptions, copyFileSync, mkdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { shown } from "../package/sources";
import { Plan } from "../project/plan";
import { linked, markerText, newFolder, oldFolder, ours, present } from "./destination";
import { CopiedFile, LinkedFolder, Output, marker } from "./output";

function makeFolder(path: string): void {
    let options = new MakeDirectoryOptions();
    options.recursive = true;
    mkdirSync(path, options);
}

// Removes a folder. A link in it is removed as a link.
function remove(path: string): void {
    let options = new RmOptions();
    options.recursive = true;
    rmSync(path, options);
}

function fill(folder: string, plan: Plan, output: Output, mark: string): void {
    // The new folder is beside the old one, so a relative link is right in both places.
    const place = realpathSync(folder);
    writeFileSync(join(folder, marker), mark);
    for (const entry of output.files) {
        const path = join(folder, entry.key);
        makeFolder(dirname(path));
        // Two names can be one on a disk that does not distinguish capital letters.
        if (present(path)) throw new Error(`${entry.key} is the same file as another one on this disk`);
        if (is<string>(entry.value)) writeFileSync(path, entry.value);
        else if (is<CopiedFile>(entry.value)) copyFileSync(entry.value.from, path);
        else if (is<LinkedFolder>(entry.value)) {
            const meant = linked(plan, entry.value);
            symlinkSync(relative(dirname(join(place, entry.key)), meant), path);
            if (realpathSync(path) !== meant) throw new Error(`The link ${entry.key} does not lead to ${meant}`);
        } else writeFileSync(path, entry.value);
    }
}

// Ends a build before the new output is in its place. The new folder belongs to this build.
function giveUp(made: string, reason: string): never {
    let rest = "";
    try {
        remove(made);
    } catch (error) {
        rest = ` ${shown(made)} could not be removed: ${error.message}.`;
    }
    throw new Error(`${reason}${rest}`);
}

// Moves the old output back. If that fails, it stays where it is, and the message names the place.
function restore(plan: Plan, old: string, made: string, reason: string): never {
    let lost: string | null = null;
    try {
        renameSync(old, plan.output);
    } catch (error) {
        lost = error.message;
    }
    const place = shown(plan.output);
    if (lost === null) giveUp(made, `${reason} ${place} is unchanged.`);
    giveUp(made, `${reason} The older output could not be moved back to ${place}: ${lost}. It is complete in ${shown(old)}.`);
}

// Moves the old output away. The result is false if there is none.
function moveAway(plan: Plan, old: string, made: string, target: string): boolean {
    const place = shown(plan.output);
    try {
        if (!present(plan.output)) return false;
        if (present(old)) throw new Error(`${shown(old)} is there`);
        renameSync(plan.output, old);
    } catch (error) {
        giveUp(made, `${error.message}. ${place} is unchanged.`);
    }
    // Nobody else reaches the folder by its old name now, so this answer stays true until it is removed.
    let right = false;
    let reason = `${place} is not the output of a build for ${target} any more.`;
    try {
        right = ours(old, target);
    } catch (error) {
        reason = `${error.message}.`;
    }
    if (!right) restore(plan, old, made, reason);
    return true;
}

// Writes the output. The result is what is wrong although the new output is in its place, or `null`.
export function writeOutput(plan: Plan, output: Output, target: string, program: string): string | null {
    const made = newFolder(plan.output);
    const old = oldFolder(plan.output);
    const place = shown(plan.output);
    try {
        makeFolder(dirname(plan.output));
        // Only one build can make this folder. For another one this fails, and it changes nothing.
        mkdirSync(made);
    } catch (error) {
        throw new Error(`${error.message}. ${place} is unchanged.`);
    }
    try {
        fill(made, plan, output, markerText(target, program));
    } catch (error) {
        giveUp(made, `${error.message}. ${place} is unchanged.`);
    }
    const older = moveAway(plan, old, made, target);
    try {
        renameSync(made, plan.output);
    } catch (error) {
        const reason = `The new output could not be moved to ${place}: ${error.message}.`;
        if (older) restore(plan, old, made, reason);
        giveUp(made, reason);
    }
    if (!older) return null;
    try {
        remove(old);
    } catch (error) {
        return `The new output is complete, but the older one could not be removed: ${error.message}. What is left of it is in ${shown(old)}.`;
    }
    return null;
}

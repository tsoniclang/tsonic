// Reads the cases of the command and runs them, each in a folder of its own.
//   == title    -- path (a file, until the next mark)    $ words, or a platform-specific invocation    ! or > a line of an error or of the output    ... anything
//   = exit code    + path (a file that has to be there)    - path (one that must not)
//   ~ path target (a link)
import assert from "node:assert/strict";
import { treeOf } from "./tree.mjs";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

// The files of a project without the store of the readers, which any command may fill.
async function projectOf(folder) {
    const files = Object.entries((await treeOf(folder)) ?? {});
    return Object.fromEntries(files.filter(([path]) => !path.startsWith("node_modules/.cache/")));
}

const marks = /^(== |~ |-- |\$ |! |> |= |\+ |- |\.\.\.$)/;

export function casesOf(text) {
    const cases = [];
    let step = null;
    for (const line of text.split("\n")) {
        const mark = marks.exec(line)?.[0].trim(),
            rest = line.slice((mark?.length ?? 0) + 1);
        if (mark === "==") {
            cases.push({ title: rest, steps: [] });
        } else if (mark === "$") {
            cases.at(-1).steps.push((step = { run: rest.split(" "), output: "", errors: "", open: false }));
        } else if (mark === "--") {
            cases.at(-1).steps.push((step = { write: rest, text: "" }));
        } else if (mark === "+") {
            cases.at(-1).steps.push((step = { read: rest, text: "" }));
        } else if (mark === "-") {
            cases.at(-1).steps.push({ absent: rest });
            step = null;
        } else if (mark === "~") {
            cases.at(-1).steps.push({ link: rest.split(" ") });
            step = null;
        } else if (mark === "!") {
            step.errors += rest + "\n";
        } else if (mark === ">") {
            step.output += rest + "\n";
        } else if (mark === "...") {
            step.open = true;
        } else if (mark === "=") {
            step.code = Number(rest);
        } else if (step?.text !== undefined) {
            step.text += line + "\n";
        }
    }
    // The empty line before the next title belongs to no file.
    for (const { steps } of cases) {
        if (steps.at(-1).text !== undefined) {
            steps.at(-1).text = steps.at(-1).text.replace(/\n\n$/, "\n");
        }
    }
    return cases;
}

// Both commands under test can be run by the same host. The adapter supplies the executable and its arguments.
export function launch(executable, prefix, folder, words, { before = [], env = process.env, timeout = 60000 } = {}) {
    return new Promise((done, fail) => {
        const child = spawn(executable, [...before, ...prefix, ...words], { cwd: folder, env, timeout });
        const out = [],
            error = [];
        child.stdout.on("data", part => out.push(part));
        child.stderr.on("data", part => error.push(part));
        child.on("error", fail);
        child.on("close", (code, signal) => {
            if (signal) {
                return fail(new Error(words.join(" ") + " ended with " + signal));
            }
            done({ code, output: Buffer.concat(out).toString(), errors: Buffer.concat(error).toString() });
        });
    });
}

export async function exercise(command, { steps }, folder) {
    await mkdir(folder, { recursive: true });
    for (const step of steps) {
        if (step.write !== undefined) {
            await mkdir(dirname(join(folder, step.write)), { recursive: true });
            await writeFile(join(folder, step.write), step.text);
        } else if (step.link !== undefined) {
            await mkdir(dirname(join(folder, step.link[0])), { recursive: true });
            await symlink(step.link[1], join(folder, step.link[0]));
        } else if (step.read !== undefined) {
            assert.deepEqual(await readFile(join(folder, step.read), "utf8"), step.text, step.read);
        } else if (step.absent !== undefined) {
            assert.deepEqual(existsSync(join(folder, step.absent)), false, step.absent);
        } else {
            const before = step.run[0] === "check" ? await projectOf(folder) : null;
            const { code, output, errors } = await command(folder, step.run);
            if (before !== null) {
                assert.deepEqual(await projectOf(folder), before, "check changed the folder");
            }
            const actual = step.open ? errors.slice(0, step.errors.length) : errors;
            assert.deepEqual(
                { code, output, errors: actual },
                { code: step.code, output: step.output, errors: step.errors },
                step.run.join(" "),
            );
        }
    }
}

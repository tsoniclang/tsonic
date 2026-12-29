import { execFileSync } from "node:child_process";
import { existsSync, globSync, lstatSync, readFileSync, writeFileSync } from "node:fs";
import { matchesGlob } from "node:path";
import { ESLint } from "eslint";
import * as prettier from "prettier";
import settings, { excluded, sources } from "../../../prettier.config.mjs";

function git(...args) {
    return execFileSync("git", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
}

function selected(file) {
    return sources.some(pattern => matchesGlob(file, pattern)) && !excluded.some(pattern => matchesGlob(file, pattern));
}

function* checkout() {
    const files = existsSync(".git")
        ? git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0")
        : globSync(sources, { exclude: ["**/node_modules", "**/.temp", "**/.analysis", "**/dist", "**/target"] });
    for (const file of files) {
        if (selected(file) && lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
            yield [file, readFileSync(file, "utf8")];
        }
    }
}

function* pushed() {
    const commits = new Set();
    for (const line of readFileSync(0, "utf8").trim().split("\n")) {
        const [, commit] = line.split(" ");
        if (!commit || /^0+$/.test(commit) || commits.has(commit)) {
            continue;
        }
        commits.add(commit);
        const range = "origin/main..." + commit;
        const files = git("diff", "--name-only", "-z", "--diff-filter=ACMRT", range).split("\0");
        for (const file of files.filter(selected)) {
            // Check the pushed bytes even when the working copy has other edits.
            yield [file, git("cat-file", "blob", commit + ":" + file)];
        }
    }
}

async function run(inputs, write) {
    const eslint = new ESLint({ fix: write });
    let count = 0;
    let failed = false;
    for (const [file, source] of inputs) {
        count++;
        const [result] = await eslint.lintText(source, { filePath: file });
        if (result.messages.length) {
            for (const { line, column, message } of result.messages) {
                console.error(`${file}:${line}:${column} ${message}`);
            }
            failed = true;
            continue;
        }
        const output = await prettier.format(result.output ?? source, { ...settings, filepath: file });
        if (output === source) {
            continue;
        }
        if (write) {
            writeFileSync(file, output);
        } else {
            console.error(file + " needs formatting");
            failed = true;
        }
    }
    console.log(`${write ? "Formatted" : "Checked"} ${count} source files.`);
    if (failed) {
        console.error("Run npm run format and commit the changes before pushing.");
        process.exitCode = 1;
    }
}

const mode = process.argv[2];
if (mode === "--pre-push") {
    await run(pushed(), false);
} else if (mode === "--check" || mode === "--write") {
    await run(checkout(), mode === "--write");
} else {
    throw Error("Expected --check, --write or --pre-push");
}

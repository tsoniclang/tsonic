import { cp, mkdir, symlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { before } from "node:test";
import { field, Program, target } from "./build.mjs";

const folder = resolve(".temp/emit/" + process.pid);
let number = 0;

before(async () => {
    await mkdir(folder + "/runtime", { recursive: true });
    await cp("dist/runtime", folder + "/runtime", { recursive: true, filter: path => !path.endsWith(".ts") });
    await writeFile(folder + "/package.json", '{ "type": "module" }');
});

// The functions and the text of the first output module, with the texts of all and the folder.
export async function run(program, provided = "") {
    const place = folder + "/case" + (number += 1), files = program.files();
    await mkdir(place, { recursive: true });
    // A run before this one made the same folders.
    await symlink(folder + "/runtime", place + "/runtime").catch(error => { if (error.code !== "EEXIST") throw error; });
    await writeFile(place + "/provided.mjs", provided);
    for (const { path, text } of files) await writeFile(place + "/" + path, text);
    return { place, text: files[0].text, texts: files.map(file => file.text), api: await import(place + "/" + files[0].path) };
}

// A program with a class of two numbers, and functions that make it and count.
export function start() {
    const program = new Program(), { int32 } = program;
    const pixel = program.record("Pixel", { red: int32, blue: int32 });
    return { program, pixel, int32 };
}

// The value in the return of the function.
export function finish(code, name, type, value, content) {
    const out = code.output(type, content);
    code.leave(out, value);
    return code.done(name, out, type, content);
}

// new Pixel(red, blue), in the slot `made`
export function build(code, made, values) {
    code.begin(made);
    values.forEach((value, position) => code.write([made, field(position, code.types[value])], value));
    code.complete(made);
    return made;
}

// it = value, where `it` is a loan for change
export function setter(program, type = program.int32) {
    const code = program.code(), it = code.input(type, "change"), from = code.input(type);
    code.write([it, target(type)], from);
    return code.done("set");
}

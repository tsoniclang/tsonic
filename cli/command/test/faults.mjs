// Loaded before the command: the call number FAULT_AT that changes files fails. FAULT_MODE says how:
//   one: only this call    on: this and all later ones    renames: this and all later ones that rename    stop: the program ends here
// Without a call number, the mode selects a change between checks of the output.
// A path outside of the folder of the test is refused before anything happens.
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { dirname, resolve, sep } from "node:path";

const at = Number(process.env.FAULT_AT),
    mode = process.env.FAULT_MODE,
    root = fs.realpathSync(process.cwd());
let count = 0;

function guard(path) {
    let folder = dirname(resolve(path));
    while (!fs.existsSync(folder)) {
        folder = dirname(folder);
    }
    const real = fs.realpathSync(folder);
    if (real === root || real.startsWith(root + sep)) {
        return;
    }
    console.error("OUTSIDE " + path);
    process.exit(98);
}

function fails(name) {
    count += 1;
    if (count < at || (count > at && mode !== "on" && mode !== "renames")) {
        return false;
    }
    if (count > at && mode === "renames" && name !== "renameSync") {
        return false;
    }
    if (mode === "stop") {
        process.exit(99);
    }
    return true;
}

// The command has checked the destination. Change it while it writes the new files.
function change(name, inputs) {
    if (name === "writeFileSync" && resolve(inputs[0]) === resolve("out/x.new/.tsonic")) {
        if (mode === "collision") {
            fs.writeFileSync("out/x.new/modules.txt", "taken");
        }
        if (mode === "old") {
            fs.writeFileSync("out/x.old", "mine\n");
        }
        if (mode === "marker") {
            fs.writeFileSync("out/x/.tsonic", "x\ntsonic-x 0.9.bad\n");
        }
    }
    if (name === "symlinkSync" && mode === "link") {
        inputs[0] = resolve("mine");
    }
}

if (mode === "claim" || mode === "inspect") {
    const stat = fs.lstatSync;
    fs.lstatSync = (file, ...rest) => {
        if (resolve(file) === resolve("out/x")) {
            if (!fs.existsSync("out/x.new")) {
                throw new Error("destination inspected before reservation");
            }
            if (mode === "inspect") {
                throw new Error("fault inspecting the destination");
            }
        }
        return stat(file, ...rest);
    };
}

if (mode === "unreadable") {
    const read = fs.readFileSync;
    fs.readFileSync = (file, ...rest) => {
        if (typeof file === "string" && resolve(file) === resolve("out/x.old/.tsonic")) {
            throw new Error("fault reading the marker");
        }
        return read(file, ...rest);
    };
}

// The positions of the paths that a call changes.
for (const [name, ...changes] of [
    ["mkdirSync", 0],
    ["writeFileSync", 0],
    ["copyFileSync", 1],
    ["symlinkSync", 1],
    ["renameSync", 0, 1],
    ["rmSync", 0],
]) {
    const original = fs[name];
    fs[name] = (...inputs) => {
        for (const position of changes) {
            guard(inputs[position]);
        }
        if (!Number.isInteger(at)) {
            change(name, inputs);
        } else if (fails(name)) {
            // A removal can fail in the middle, and a file can be written in part.
            if (name === "rmSync" && fs.existsSync(inputs[0] + "/.tsonic")) {
                original(inputs[0] + "/.tsonic");
            }
            if (name === "writeFileSync") {
                original(inputs[0], "");
            }
            throw new Error("fault in " + name);
        }
        return original(...inputs);
    };
}
syncBuiltinESMExports();

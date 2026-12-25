// Loaded before the command: the call number FAULT_AT that changes files fails. FAULT_MODE says how:
//   one: only this call    on: this and all later ones    renames: this and all later ones that rename    stop: the program ends here
// A path outside of the folder of the test is refused before anything happens.
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { dirname, resolve, sep } from "node:path";

const at = Number(process.env.FAULT_AT), mode = process.env.FAULT_MODE, root = fs.realpathSync(process.cwd());
let count = 0;

function guard(path) {
    let folder = dirname(resolve(path));
    while (!fs.existsSync(folder)) folder = dirname(folder);
    const real = fs.realpathSync(folder);
    if (real === root || real.startsWith(root + sep)) return;
    console.error("OUTSIDE " + path);
    process.exit(98);
}

function fails(name) {
    count += 1;
    if (count < at || (count > at && mode !== "on" && mode !== "renames")) return false;
    if (count > at && mode === "renames" && name !== "renameSync") return false;
    if (mode === "stop") process.exit(99);
    return true;
}

// The positions of the paths that a call changes.
for (const [name, ...changes] of [["mkdirSync", 0], ["writeFileSync", 0], ["copyFileSync", 1], ["symlinkSync", 1], ["renameSync", 0, 1], ["rmSync", 0]]) {
    const original = fs[name];
    fs[name] = (...inputs) => {
        for (const position of changes) guard(inputs[position]);
        if (fails(name)) {
            // A removal can fail in the middle, and a file can be written in part.
            if (name === "rmSync" && fs.existsSync(inputs[0] + "/.tsonic")) original(inputs[0] + "/.tsonic");
            if (name === "writeFileSync") original(inputs[0], "");
            throw new Error("fault in " + name);
        }
        return original(...inputs);
    };
}
syncBuiltinESMExports();

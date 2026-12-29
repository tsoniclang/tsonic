// The functions a target makes available to callers in its own language.
import { Fields } from "./fields";
import { TextValue } from "./value";

export interface Entries {
    entry(this: mut<this>, path: TextValue, name: string): void;
}

export function readExports<T extends Entries>(own: mut<Fields>, plan: mut<T>): void {
    let exports = own.object("exports");
    if (exports === null) {
        return;
    }
    const paths = exports.names();
    if (paths.count === 0) {
        exports.refuse(own.place("exports"), "At least one module has to be named.");
    }
    for (const path of paths) {
        const module = new TextValue(path, exports.place(path));
        const names = exports.texts(path);
        if (names.count === 0) {
            exports.refuse(module.at, "At least one function has to be named.");
        }
        for (const name of names) {
            plan.entry(module, name.text);
        }
    }
    own.absorb(exports);
}

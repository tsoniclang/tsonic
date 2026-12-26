import { quoted } from "@command/output/json";
import { Findings } from "@command/output/finding";
import { Sources, isFile } from "@command/package/sources";
import { noFields, readSettings, settingsName } from "@command/settings/package";
import { NewFile } from "@command/target";
import { basename, join } from "node:path";
import { edition, pinned } from "../libraries/cargo";
import { version } from "../libraries/tool";

const editorText = `{
    "compilerOptions": {
        "module": "nodenext",
        "moduleSuffixes": [".rust", ""],
        "allowImportingTsExtensions": true,
        "noEmit": true
    },
    "include": ["src"]
}
`;

function packageName(folder: string): string {
    let name = "";
    for (const code of basename(folder)) {
        const letter = (code >= "a".code && code <= "z".code) || (code >= "A".code && code <= "Z".code);
        const digit = code >= "0".code && code <= "9".code;
        if (name.isEmpty && !letter) name = "app-";
        name += letter || digit || code === "_".code ? string.fromCode(code) ?? "-" : "-";
    }
    if (name.isEmpty) return "app";
    if (name === "build" || name === "deps" || name === "examples" || name === "incremental") return "app-" + name;
    return name;
}

// The shared interface currently passes only the library flag.
function multiple(folder: string): boolean {
    const path = join(folder, settingsName);
    if (!isFile(path)) return false;
    let findings = new Findings();
    let sources = new Sources();
    const file = sources.text(path, findings);
    if (file === null) throw new Error("Cannot read the package settings.");
    let fields = noFields();
    const settings = readSettings(move(file), "rust", fields, findings);
    if (settings === null) throw new Error("Cannot read the Rust settings.");
    return settings.targets.names.count > 1;
}

export function created(folder: string, library: boolean, output: string): NewFile[] {
    let files: NewFile[] = [];
    const name = packageName(folder);
    const multi = library && multiple(folder);
    const root = multi ? "lib.rs" : "src/native.rs";
    const include = multi ? ', "lib.rs"' : "";
    const target = library ? `include = ["src/**", "tsonic.json", "LICENSE*"${include}]

[lib]
path = "${root}"` : `
[[bin]]
name = "${name}"
path = ${quoted(output + "/main.rs").split("\u007f").join("\\u007f")}`;
    const cargo = `[package]
name = "${name}"
version = "0.1.0"
edition = "${edition}"
rust-version = "${pinned}"
${target}

[dependencies]
tsonic_runtime = "=${version()}"

[profile.release]
panic = "abort"
`;
    files.add(new NewFile("Cargo.toml", cargo));
    if (library) files.add(new NewFile(root, ""));
    files.add(new NewFile("tsconfig.json", editorText));
    return move(files);
}

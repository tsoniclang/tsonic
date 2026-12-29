import { quoted } from "@command/output/json";
import { cleaned } from "@command/settings/paths";
import { relative } from "node:path";
import { roots } from "../reader/tool";

// Cargo resolves the target path from the directory of the manifest.
export function projectIssue(folder: string, output: string, start: boolean): string | null {
    const fields = roots(folder);
    if (!fields[0].isEmpty()) {
        return "Cannot inspect Cargo.toml. " + fields[0];
    }
    const file = start ? "main.rs" : "lib.rs";
    const path = cleaned(relative(folder, output) + "/" + file);
    const line = "path = " + quoted(path).split("\u007f").join("\\u007f");
    if (start) {
        if (fields[1].isEmpty()) {
            return 'Set name = "app" in [package] of Cargo.toml.';
        }
        let found = false;
        for (let i: uint32 = 3; i < fields.len(); i += 1) {
            if (cleaned(fields[i]) === path) {
                found = true;
            }
        }
        if (!found) {
            return "In Cargo.toml use\n[[bin]]\nname = " + quoted(fields[1]) + "\n" + line;
        }
    } else if (cleaned(fields[2]) !== path) {
        return "In Cargo.toml use\n[lib]\n" + line;
    }
    return null;
}

export const handbook = "https://tsonic.org/handbook/rust/build/";

export function setup(): string {
    return `Use Rust 1.98.1 or newer. In a new application run cargo init --bin --name app.
Use only trusted dependencies. Even during check, Rustdoc can run their
build scripts and procedural macros with your permissions.
Move the unused src/main.rs outside src. Keep edition = "2024" in [package].
Add to Cargo.toml (adjust the output path if configured):
[[bin]]
name = "app"
path = "out/rust/main.rs"

For library output use [lib] with path = "out/rust/lib.rs" instead of [[bin]].
cargo add --path node_modules/@tsonic/rust/runtime
Add each native library as a direct path dependency before fetching.
cargo fetch
npx tsonic build
cargo build --release
For an application run cargo run --release.`;
}

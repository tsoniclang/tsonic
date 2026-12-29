import { manifest, version, toolVersion } from "./tool";

export const pinned = "1.98.1";
export const edition = "2024";

function compatible(text: string): boolean {
    if (text.isEmpty()) {
        return true;
    }
    const parts = text.split(".");
    if (parts.len() !== 2 && parts.len() !== 3) {
        return false;
    }
    const minimum = pinned.split(".");
    let different = false;
    for (let i: uint32 = 0; i < parts.len(); i += 1) {
        const value = parseUint32(parts[i]);
        const floor = parseUint32(minimum[i]);
        if (value === null || floor === null) {
            return false;
        }
        if (!different && value < floor) {
            return false;
        }
        if (value > floor) {
            different = true;
        }
    }
    return parts.len() === 3 || different;
}

// Pure programs require no cargo or rustc invocation.
export function mismatch(folder: string, files: mut<Set<string>>): string | null {
    const fields = manifest(folder);
    if (!fields[0].isEmpty()) {
        return "For a new application run cargo init --bin --name app. Cannot read Cargo.toml. " + fields[0];
    }
    if (fields.len() > 5) {
        files.insert(fields[5]);
    }
    if (fields[1] !== edition) {
        return `Cargo.toml declares edition "${fields[1]}". Set edition = "${edition}".`;
    }
    if (!compatible(fields[2])) {
        return `Cargo.toml declares rust-version "${fields[2]}". Set rust-version = "${pinned}" or later.`;
    }
    const add = "Run cargo add --path node_modules/@tsonic/rust/runtime.";
    if (fields[3] !== "tsonic_runtime") {
        return "Cargo.toml needs the installed runtime. " + add;
    }
    if (fields[4] !== version()) {
        return (
            `Installed runtime version "${fields[4]}" differs from ${version()}. Install @tsonic/rust@${version()}. ` +
            add
        );
    }
    return null;
}

// Toolchains can differ by working directory. A standard library document
// can be read without Cargo. A later crate still needs the other tools.
export class Tools {
    private compilers: Set<string>;
    private projects: Set<string>;

    constructor() {
        this.compilers = new Set<string>();
        this.projects = new Set<string>();
    }

    missing(this: mut<Tools>, folder: string, project: boolean): string | null {
        if (!this.compilers.contains(folder)) {
            const report = toolVersion(folder, "rustc");
            const words = report.split(" ");
            if (words.len() < 2 || words[0] !== "rustc" || words[1].isEmpty() || !compatible(words[1].split("-")[0])) {
                const found = report.isEmpty() ? "unavailable" : report;
                return `rustc is ${found}. Install Rust ${pinned} or later and check RUSTC and PATH.`;
            }
            this.compilers.insert(folder);
        }
        if (project && !this.projects.contains(folder)) {
            if (toolVersion(folder, "rustdoc").isEmpty()) {
                return "Cannot run rustdoc. Install Rust with rustdoc on PATH.";
            }
            if (toolVersion(folder, "cargo").isEmpty()) {
                return "Cannot run cargo. Install Cargo and check PATH.";
            }
            this.projects.insert(folder);
        }
        return null;
    }
}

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

// Cargo has applied workspace inheritance before these checks. The caller names the command that adds the runtime.
export function mismatch(folder: string, add: string, files: mut<Set<string>>): string | null {
    const fields = manifest(folder);
    if (!fields[0].isEmpty()) {
        const start = "Run cargo init --bin --name app for an application or cargo init --lib for a library.";
        return `${start} Cannot read Cargo.toml. ${fields[0]}`;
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
    if (fields[3] !== "tsonic_runtime") {
        return `Cargo.toml needs the installed runtime. Run ${add}.`;
    }
    if (fields[4] !== version()) {
        const found = `Installed runtime version "${fields[4]}" differs from ${version()}.`;
        return `${found} Install @tsonic/rust@${version()}. Run ${add}.`;
    }
    return null;
}

// Toolchains can differ by working directory. Crate inspection also needs Rustdoc.
export class Tools {
    // The report of the compiler for each working folder.
    private compilers: Map<string, string>;
    private projects: Set<string>;

    constructor() {
        this.compilers = new Map<string, string>();
        this.projects = new Set<string>();
    }

    /** The report of the compiler for a folder that was checked. Folders with one report share their standard library. */
    compiler(folder: string): string {
        return this.compilers.get(folder) ?? folder;
    }

    missing(this: mut<Tools>, folder: string, project: boolean): string | null {
        if (!this.compilers.containsKey(folder)) {
            const report = toolVersion(folder, "rustc");
            const words = report.split(" ");
            if (words.len() < 2 || words[0] !== "rustc" || words[1].isEmpty() || !compatible(words[1].split("-")[0])) {
                const found = report.isEmpty() ? "unavailable" : report;
                return `rustc is ${found}. Run rustup toolchain install ${pinned} and check RUSTC and PATH.`;
            }
            if (toolVersion(folder, "cargo").isEmpty()) {
                return `Cannot run cargo. Run rustup toolchain install ${pinned} and check PATH.`;
            }
            this.compilers.set(folder, report);
        }
        if (project && !this.projects.contains(folder)) {
            if (toolVersion(folder, "rustdoc").isEmpty()) {
                return `Cannot run rustdoc. Run rustup toolchain install ${pinned} and check PATH.`;
            }
            this.projects.insert(folder);
        }
        return null;
    }
}

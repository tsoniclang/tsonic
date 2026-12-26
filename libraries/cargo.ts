import { manifest, version } from "./tool";

export const pinned = "1.98.1";
export const edition = "2024";

function compatible(text: string): boolean {
    if (text.isEmpty) return true;
    const parts = text.split(".");
    if (parts.count !== 2 && parts.count !== 3) return false;
    const minimum = pinned.split(".");
    let different = false;
    for (let i: uint32 = 0; i < parts.count; i += 1) {
        const value = uint32.parse(parts[i]);
        const floor = uint32.parse(minimum[i]);
        if (value === null || floor === null) return false;
        if (!different && value < floor) return false;
        if (value > floor) different = true;
    }
    return parts.count === 3 || different;
}

// Pure programs require no cargo or rustc invocation.
export function mismatch(folder: string, files: mut<Set<string>>): string | null {
    const fields = manifest(folder);
    if (!fields[0].isEmpty) return "For a new application run cargo init --bin --name app. Cannot read Cargo.toml. " + fields[0];
    if (fields.count > 5) files.add(fields[5]);
    if (fields[1] !== edition) return `Cargo.toml declares edition "${fields[1]}". Set edition = "${edition}".`;
    if (!compatible(fields[2])) return `Cargo.toml declares rust-version "${fields[2]}". Set rust-version = "${pinned}" or later.`;
    const add = "Run cargo add --path node_modules/@tsonic/rust/runtime.";
    if (fields[3] !== "tsonic_runtime") return "Cargo.toml needs the installed runtime. " + add;
    if (fields[4] !== version()) {
        return `Installed runtime version "${fields[4]}" differs from ${version()}. Install @tsonic/rust@${version()}. ` + add;
    }
    return null;
}

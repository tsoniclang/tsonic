import { quoted } from "@command/output/json";
import { cleaned } from "@command/settings/paths";
import { relative } from "node:path";
import { roots } from "../libraries/tool";

// Cargo resolves the target path from the directory of the manifest.
export function projectIssue(folder: string, output: string, start: boolean): string | null {
    const fields = roots(folder);
    if (!fields[0].isEmpty) return "Cannot inspect Cargo.toml. " + fields[0];
    const file = start ? "main.rs" : "lib.rs";
    const path = cleaned(relative(folder, output) + "/" + file);
    const line = "path = " + quoted(path).split("\u007f").join("\\u007f");
    if (start) {
        if (fields[1].isEmpty) return 'Set name = "app" in [package] of Cargo.toml.';
        let found = false;
        for (let i: uint32 = 4; i < fields.count; i += 1) {
            if (cleaned(fields[i]) === path) found = true;
        }
        if (!found) return "In Cargo.toml use\n[[bin]]\nname = " + quoted(fields[1]) + "\n" + line;
    } else if (cleaned(fields[2]) !== path) return "In Cargo.toml use\n[lib]\n" + line;
    if (fields[3] !== "abort") return 'In Cargo.toml set panic = "abort" under [profile.release].';
    return null;
}

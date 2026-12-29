import { AppContext } from "System";
import { Path, Directory, File } from "System.IO";

function folder(): string {
    return Path.GetFullPath(Path.Combine(AppContext.BaseDirectory(), "..", "share", "tsonic-csharp"));
}

export function runtime(): string {
    const path = Path.Combine(folder(), "runtime");
    if (!Directory.Exists(path)) {
        throw new Error("Missing runtime " + path);
    }
    return path;
}

export function program(): string {
    return "tsonic-csharp " + File.ReadAllText(Path.Combine(folder(), "version")).trim();
}

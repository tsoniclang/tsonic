// Paths inside of a package. They have `/` between their parts on every platform.
import { isAbsolute } from "node:path";

// The parts of a path without `.` and empty ones. The path of the package itself is empty.
export function cleaned(path: string): string {
    let parts: string[] = [];
    for (const part of path.split("/")) {
        if (!part.isEmpty && part !== ".") {
            parts.add(part);
        }
    }
    return parts.join("/");
}

export function staysInside(path: string): boolean {
    if (isAbsolute(path) || path.startsWith("/") || path.contains("\\")) {
        return false;
    }
    for (const part of path.split("/")) {
        if (part === "..") {
            return false;
        }
    }
    return true;
}

// Whether a path is a folder or something in it.
export function holds(folder: string, path: string): boolean {
    return folder.isEmpty || path === folder || path.startsWith(`${folder}/`);
}

// The rest of a path in a folder.
export function within(folder: string, path: string): string {
    if (folder.isEmpty) {
        return path;
    }
    const start = path.start.after(`${folder}/`);
    return start === null ? path : path.slice(start);
}

export function joined(folder: string, path: string): string {
    if (folder.isEmpty) {
        return path;
    }
    return path.isEmpty ? folder : `${folder}/${path}`;
}

// What stands between two texts, or `null` if there is nothing or something else.
export function between(text: string, before: string, after: string): string | null {
    const start = text.start.after(before);
    if (start === null) {
        return null;
    }
    const rest = text.slice(start);
    const end = after.isEmpty ? rest.end : rest.findLast(after);
    if (end === null || end === rest.start || !rest.endsWith(after)) {
        return null;
    }
    return rest.slice(rest.start, end);
}

export function replaced(text: string, part: string, by: string): string {
    return text.split(part).join(by);
}
export function forward(path: string): string {
    return replaced(path, "\\", "/");
}

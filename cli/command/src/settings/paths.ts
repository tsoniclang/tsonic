// Paths inside of a package. They have `/` between their parts on every platform.
import { isAbsolute } from "node:path";

// The parts of a path without `.` and empty ones. The path of the package itself is empty.
export function cleaned(path: string): string {
    let parts: string[] = [];
    for (const part of path.split("/")) {
        if (!part.isEmpty() && part !== ".") {
            parts.push(part);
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
    return folder.isEmpty() || path === folder || path.startsWith(`${folder}/`);
}

// The rest of a path in a folder.
export function within(folder: string, path: string): string {
    if (folder.isEmpty()) {
        return path;
    }
    const first = path.after(path.start(), `${folder}/`);
    return first === null ? path : path.slice(first);
}

export function joined(folder: string, path: string): string {
    if (folder.isEmpty()) {
        return path;
    }
    return path.isEmpty() ? folder : `${folder}/${path}`;
}

// What stands between two texts, or `null` if there is nothing or something else.
export function between(text: string, opening: string, closing: string): string | null {
    const first = text.after(text.start(), opening);
    if (first === null) {
        return null;
    }
    const rest = text.slice(first);
    const last = closing.isEmpty() ? rest.end() : rest.findLast(closing);
    if (last === null || last.compare(rest.start()) === 0 || !rest.endsWith(closing)) {
        return null;
    }
    return rest.slice(rest.start(), last);
}

export function replaced(text: string, part: string, by: string): string {
    return text.split(part).join(by);
}
export function forward(path: string): string {
    return replaced(path, "\\", "/");
}

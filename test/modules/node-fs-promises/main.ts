import { access, readFile } from "node:fs/promises";

export async function main(): Task<void> {
    await access("package.json");
    const bytes = await readFile("package.json");
    if (bytes.count === 0) throw new Error("read");
}

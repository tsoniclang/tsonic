import { readFile } from "node:fs/promises";

// The category and the text of each failure, as the frontend declares them. The program itself gives the text of a `throw`.
export async function failureTexts() {
    const source = await readFile(
        new URL("../src/types/domains/operators.ts", import.meta.resolve("@tsonic/host/build")),
        "utf8",
    );
    const texts = Object.fromEntries(
        Array.from(source.matchAll(/new Fault\("(\w+)", "([^"]*)"\)/g), ([, name, text]) => [name, text]),
    );
    delete texts.Throw;
    return texts;
}

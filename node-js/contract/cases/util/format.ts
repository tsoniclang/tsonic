import { format, formatWithOptions, FormatOptions } from "node:util";
import { stdout } from "node:process";

export function main(): void {
    if (format("%%=%s %%", "a") !== "%=a %" || format("%s %s %d", "a") !== "a %s %d") {
        throw new Error("escaped percent or missing arguments");
    }
    if (format("%", "a") !== "% a" || format("%q", "a") !== "%q a") throw new Error("literal");
    stdout().write(format("%s %i %d %f %o %O %%", "alpha", "3.75", "4.50", "1.30e2", "b", "c") + "\n");
    stdout().write(format("%i %d %f", "3.75", "bad", "1.5") + "\n");
    stdout().write(format("%i/%f/%d", " 16 ", "16", "16") + "\n");
    stdout().write(format("%i/%f/%d", "-0", "-0", "-0") + "\n");
    stdout().write(format("test", "a", "b", "c", "d", "e", "f", "g", "h", "i") + "\n");
    stdout().write(format("%% %s") + "\n");
    let options = new FormatOptions();
    options.maxStringLength = 2;
    stdout().write(formatWithOptions(options, "%o", "abcdef") + "\n");
}

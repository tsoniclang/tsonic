// The process that checks refused examples. It loads the command once and evaluates its entry for each of them.
// node refusals.mjs COMMAND CASES RESULTS, in the folder of the project. Each result is a line of its own, so that
// the caller sees the ones before an early end.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { pathToFileURL } from "node:url";

const [command, cases, results] = process.argv.slice(2);

let text = "";
let ended = null;
const { exit } = process;
const written = { out: process.stdout.write, errors: process.stderr.write };

// The command reads its words and its folder from the process, prints to it and ends it.
function take(number) {
    text = "";
    ended = null;
    process.argv.splice(1, Infinity, command, "check", "--diagnostics", "1000");
    process.stdout.write = process.stderr.write = part => {
        text += part;
        return true;
    };
    process.exit = code => {
        ended ??= code;
        throw new Error("The command ended");
    };
    syncBuiltinESMExports();
    return pathToFileURL(command) + "?example=" + number;
}

function giveBack() {
    process.stdout.write = written.out;
    process.stderr.write = written.errors;
    process.exit = exit;
    syncBuiltinESMExports();
}

for (const { number, settings } of JSON.parse(readFileSync(cases, "utf8"))) {
    writeFileSync("tsonic.json", JSON.stringify(settings));
    try {
        await import(take(number));
    } catch (error) {
        // The library of the command puts the error of `exit` into one of its own.
        if (ended === null) {
            throw error;
        }
    } finally {
        giveBack();
    }
    appendFileSync(results, JSON.stringify({ number, status: ended ?? 0, text }) + "\n");
}

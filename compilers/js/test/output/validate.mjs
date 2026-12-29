import { text } from "node:stream/consumers";
import vm from "node:vm";

// Reads module texts from the input and lets V8 compile each one. Nothing is executed.
const failures = [];
for (const [index, source] of JSON.parse(await text(process.stdin)).entries()) {
    try {
        new vm.SourceTextModule(source);
    } catch (error) {
        failures.push(index + ": " + error.message);
    }
}
process.stdout.write(JSON.stringify(failures));

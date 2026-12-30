// Examples with their own settings, package or commands. Each has its own installation.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { install } from "./packages.mjs";
import { inLanes, run } from "./process.mjs";
import { writeOwn } from "./tree.mjs";

const mostAtOnce = 4;
const verbs = ["new", "build", "check", "help", "--version", "--help"];

const placeOf = (folder, example) => join(folder, example.folder);

export function writeProjects(folder, examples) {
    for (const example of examples) {
        mkdirSync(placeOf(folder, example), { recursive: true });
        writeOwn(placeOf(folder, example), example);
    }
}

// The output folder that the settings of the example select.
function outputOf({ sources }, name) {
    const text = sources.get("tsonic.json")?.code;
    const settings = text === undefined ? {} : JSON.parse(text);
    return (settings.targets?.[name]?.output ?? settings.output ?? "out/{target}").replaceAll("{target}", name);
}

// `npx tsonic new js` is the launcher's form of `new`.
function tsonicWords(line, { name, command }) {
    const [verb, ...words] = line.split(/\s+/).slice(2);
    if (!verbs.includes(verb)) {
        return null;
    }
    return [...command, verb, ...(verb === "new" && words[0] === name ? words.slice(1) : words)];
}

async function checkProject(place, example, context) {
    const { name, target, libraries } = context;
    install(place, libraries, target.wrapper);
    await target.setup(place, outputOf(example, name), libraries);
    const step = async (line, words) => {
        if (!words) {
            throw new Error(`Cannot run this line on ${name}: ${line}`);
        }
        const ran = await run(place, words, { minutes: 10 });
        if (ran.status !== 0) {
            throw new Error(`${line}\n${ran.text}`);
        }
        return ran.output;
    };
    const isTsonic = line => line.startsWith("npx tsonic ");
    const complete = example.commands.some(line => !isTsonic(line));
    for (const text of example.commands) {
        const line = text.trim();
        const output = await step(line, isTsonic(line) ? tsonicWords(line, context) : target.shell(line));
        // The page leaves the platform build and the start to the reader.
        if (!complete && line.startsWith("npx tsonic build")) {
            for (const words of [target.build(output), target.start(output)]) {
                if (words) {
                    await step(words.join(" "), words);
                }
            }
        }
    }
}

export async function checkProjects(folder, examples, context) {
    await inLanes(mostAtOnce, examples, async example => {
        try {
            await checkProject(placeOf(folder, example), example, context);
        } catch (error) {
            context.fail(example, error.message);
        }
    });
}

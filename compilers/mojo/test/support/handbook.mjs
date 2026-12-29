// Target-specific operations for the shared handbook runner.
import { join } from "node:path";
import { limitedAsync } from "./build.mjs";
import { buildLine, command } from "./command.mjs";
import { environment } from "./environment.mjs";

function install(place, packages) {
    environment(
        place,
        packages.map(({ name, source, version, direct }) => ({ name, version, direct, tsonic: source, fixture: true })),
    );
}

async function run(place, [program, ...args]) {
    const { code, out, errors } = await limitedAsync(program, args, place);
    return { status: code, output: out, text: out + errors };
}

export async function compile(place, libraries, build) {
    install(place, libraries);
    return run(place, [...command, build ? "build" : "check"]);
}

async function checked(place, args) {
    const result = await run(place, args);
    if (result.status !== 0) {
        throw new Error(result.text);
    }
    return result.output;
}

function build(place, output) {
    const [tool, args] = buildLine(place, output, ["-j", "1", "-O1"]);
    return checked(place, [tool, ...args]);
}

export async function execute(place, output) {
    await build(place, output);
    return run(place, [join(place, "app")]);
}

export async function commands(place, lines, libraries) {
    install(place, libraries);
    let printed;
    for (const line of lines) {
        if (line === "pixi run build") {
            const output = await checked(place, [...command, "build"]);
            await build(place, output);
        } else if (line === "./app") {
            await checked(place, [join(place, "app")]);
        } else if (line.startsWith("pixi run tsonic-mojo ")) {
            printed = await checked(place, [...command, ...line.split(/\s+/).slice(3)]);
        } else if (line.startsWith("pixi run mojo build ") && printed?.split("\n").includes(line.slice(9))) {
            await build(place, printed);
        } else {
            throw new Error("Unexpected command " + line);
        }
    }
}

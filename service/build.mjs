// One checked producer, one Cargo invocation and one reader package for the common run.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { stageCommand } from "../host/index.mjs";
import { createProducer } from "./producer.mjs";
import { compileCommand } from "./command.mjs";
import { prepareLocalService } from "./stage.mjs";

const libs = dirname(import.meta.dirname);
const json = file => JSON.parse(readFileSync(file, "utf8"));
const copy = (source, destination) => cpSync(source, destination, { recursive: true, force: false, errorOnExist: true });

function machine() {
    if (process.platform === "linux" && process.arch === "x64") return "linux";
    if (process.platform === "darwin" && process.arch === "arm64") return "macos";
    throw Error("The platform service requires Linux x64 or macOS arm64");
}

function install(producer, rust, stageBackend) {
    const packages = join(producer, "node_modules/@tsonic");
    const { dependencies, version } = json(join(producer, "package.json"));
    mkdirSync(packages, { recursive: true });
    for (const name of ["common", "platform-rust", "rust"]) {
        const source = name === "rust" ? rust : join(libs, name);
        const pkg = json(join(source, "package.json"));
        if (pkg.name !== "@tsonic/" + name || pkg.version !== version || dependencies[pkg.name] !== version) {
            throw Error("Incompatible service input " + source);
        }
        const folder = join(packages, name);
        if (name === "rust") {
            stageBackend(folder, name, version);
            copy(join(rust, "dist/runtime"), join(folder, "runtime"));
            continue;
        }
        mkdirSync(folder);
        const files = ["package.json", "tsonic.json", "src"];
        if (name === "platform-rust") files.push("Cargo.toml", "Cargo.lock");
        for (const file of files) copy(join(source, file), join(folder, file));
    }
    return join(packages, "platform-rust");
}

function compile(command, cwd) {
    execFileSync(process.execPath, [command, "build"], { cwd, stdio: ["ignore", 2, 2] });
}

export async function buildService(checkout, destination) {
    const system = machine();
    const rust = realpathSync(checkout);
    const require = createRequire(join(rust, "package.json"));
    const host = resolve(dirname(require.resolve("@tsonic/host/build")), "..");
    const javascript = realpathSync(join(rust, "node_modules/@tsonic/javascript"));
    const { stageBackend } = await import(pathToFileURL(join(host, "launcher/release.mjs")));
    const { commandPackage, commandSources } = await import(pathToFileURL(join(rust, "scripts/command-package.mjs")));
    mkdirSync(resolve(destination));
    const root = realpathSync(destination);
    const command = join(root, "command");
    await stageCommand(commandPackage, command);
    await compileCommand(javascript, command, await commandSources());

    const producer = join(root, "producer");
    createProducer(producer);
    const platform = install(producer, rust, stageBackend);
    compile(join(command, "out/js/start.mjs"), producer);

    const build = prepareLocalService(producer, join(root, "service"), system);
    const messages = execFileSync("cargo", [
        "build", "--release", "--offline", "--locked", "--lib", "-j", "2", "--message-format=json"
    ], {
        cwd: build.project, encoding: "utf8", maxBuffer: 32 * 1024 * 1024,
        env: { ...process.env, CARGO_TARGET_DIR: join(root, "target") }
    });
    const { directory, archive, companion } = build.pack(messages);
    const result = {
        system, producer, platform, service: directory,
        archive: join(directory, archive), companion: join(directory, companion)
    };
    writeFileSync(join(root, "result.json"), JSON.stringify(result, null, 4) + "\n", { flag: "wx" });
    return result;
}

if (import.meta.main) {
    if (process.argv.length !== 4) throw Error("Usage: node service/build.mjs RUST_DIRECTORY NEW_DIRECTORY");
    console.log(JSON.stringify(await buildService(process.argv[2], process.argv[3])));
}

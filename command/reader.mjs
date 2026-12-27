import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { packageOf } from "../libraries/package.mjs";
import { answerSteps, linkSteps } from "./steps.mjs";
import { support, supported } from "./support.mjs";

const root = new URL("../", import.meta.url), load = createRequire(import.meta.url);

export function input(content) { return content; }

export function program() { return "tsonic-js " + JSON.parse(readFileSync(new URL("package.json", root), "utf8")).version; }

export function runtime() { return fileURLToPath(new URL("dist/runtime/", root)); }

// The methods of a class without a static function of the same name.
function ordinary(ts, { members }) {
    const names = fixed => members.filter(row => (row.modifiers?.some(mark => mark.kind === ts.SyntaxKind.StaticKeyword) ?? false) === fixed).map(row => row.name?.text);
    const fixed = names(true);
    return names(false).filter(name => name !== undefined && !fixed.includes(name));
}

export function exported(path) {
    const ts = load("typescript");
    const file = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, false, ts.ScriptKind.JS), names = new Set();
    const classes = new Map();
    for (const row of file.statements) {
        if (ts.isClassDeclaration(row) && row.name) classes.set(row.name.text, ordinary(ts, row));
    }
    const expose = (name, local) => {
        names.add(name);
        for (const method of classes.get(local) ?? []) names.add(`${name}#${method}`);
    };
    const bound = name => {
        if (ts.isIdentifier(name)) names.add(name.text);
        else for (const element of name.elements) if (!ts.isOmittedExpression(element)) bound(element.name);
    };
    const marked = (statement, kind) => statement.modifiers?.some(row => row.kind === kind) ?? false;
    for (const statement of file.statements) {
        if (ts.isExportDeclaration(statement)) {
            const clause = statement.exportClause;
            if (clause === undefined) names.add("*");
            else if (ts.isNamespaceExport(clause)) names.add(clause.name.text);
            else for (const element of clause.elements) {
                const local = statement.moduleSpecifier ? undefined : (element.propertyName ?? element.name).text;
                expose(element.name.text, local);
            }
        } else if (marked(statement, ts.SyntaxKind.ExportKeyword) && !marked(statement, ts.SyntaxKind.DefaultKeyword)) {
            if (ts.isVariableStatement(statement)) for (const row of statement.declarationList.declarations) bound(row.name);
            else if (statement.name !== undefined) expose(statement.name.text, statement.name.text);
        }
    }
    return [...names];
}

const urlOf = path => encodeURI(path.replaceAll("\\", "/")).replaceAll("?", "%3F").replaceAll("#", "%23");

// The first folder upwards that is there. The output is not, before the first build.
function present(folder) {
    while (!existsSync(folder)) folder = dirname(folder);
    return folder;
}

// The import of a path from a module in `folder`. Nothing has to be there yet, and links are not followed.
export function planned(folder, path) {
    const url = urlOf(relative(folder, path));
    return url.startsWith("../") ? url : "./" + url;
}

// How a module in `folder` imports a file by its path. The file is there, and both paths are the real ones.
export function pathTo(folder, path) {
    const there = present(folder);
    return planned(join(realpathSync(there), relative(there, folder)), realpathSync(path));
}

const lookup = `import { readFileSync } from "node:fs";
const found = name => { try { return import.meta.resolve(name); } catch { return null; } };
process.stdout.write(JSON.stringify(JSON.parse(readFileSync(0, "utf8")).map(found)));`;

// The URL that Node finds for each name in a module of `folder`, or null. "import.meta.resolve" asks from its own module, and
// a text that Node evaluates is a module of the current folder. The new process has none of the conditions and hooks that this
// one was started with. No code of a package runs.
function lookedUp(names, folder) {
    const env = { ...process.env };
    delete env.NODE_OPTIONS;
    const { error, status, stdout, stderr } = spawnSync(process.execPath, ["--input-type=module", "--eval", lookup],
        { cwd: present(folder), env, input: JSON.stringify(names), encoding: "utf8", maxBuffer: 2 ** 26 });
    if (error !== undefined) throw error;
    if (status !== 0) throw new Error("Node could not look up the native files.\n" + stderr);
    return JSON.parse(stdout);
}

function isFile(url, path) {
    if (!url?.startsWith("file:")) return false;
    const found = fileURLToPath(url);
    return existsSync(found) && realpathSync(found) === path;
}

// How a module in `folder` imports the native files of libraries: by the name of the package, because npm can put the library
// elsewhere when the program is installed, or by the path if Node finds another file or none with this name.
export function named(folder, paths) {
    if (paths.length === 0) return [];
    const files = paths.map(path => realpathSync(path));
    const names = files.map(file => {
        const owner = packageOf(file);
        return owner === null ? null : urlOf(join(owner.name, relative(owner.folder, file)));
    });
    const found = lookedUp(names.map(name => name ?? ""), folder);
    return files.map((file, position) => isFile(found[position], file) ? names[position] : pathTo(folder, file));
}

export class Reader {
    #uses = [];
    #members = [];
    #sites = [];
    #modules = [];
    #steps = [];
    #at = -1;

    use(instance, folder, specifier) { this.#uses.push({ instance, folder, specifier, names: [] }); }
    name(name) { this.#uses.at(-1).names.push(name); }
    member(name) { this.#members.push(name); }

    read(folder) {
        const { find } = load("../libraries/find.mjs");
        const found = this.#uses.map(row => find(row.specifier, row.folder));
        const uses = this.#uses.map(({ names }, position) => ({ library: found[position], names })).filter(row => row.library.found);
        if (uses.length > 0) this.#modules = supported(load("../libraries/describe.mjs").describe(folder, uses, this.#members), support);
        this.#start(answerSteps(this.#modules, found));
    }

    site(id, instance, module, name) { this.#sites.push({ id, instance, module, name }); }

    link(folder) {
        if (this.#modules.length === 0) return this.#start([]);
        const { reaches } = load("../libraries/find.mjs"), { contentOf } = load("../libraries/homes.mjs"), { isBuiltin } = load("node:module");
        const loads = ({ module, types }) => isBuiltin(module) || reaches(module, folder, types);
        this.#start(linkSteps(this.#sites, this.#modules, { loads, contentOf }));
    }

    #start(steps) {
        this.#steps = [...steps];
        this.#at = -1;
    }

    steps() { return this.#steps; }

    next() {
        this.#at += 1;
        return this.#at < this.#steps.length;
    }

    #value(position, form) {
        const value = this.#steps[this.#at][position + 1];
        if (typeof value !== form) throw new Error("Expected a " + form + " at " + position + " of " + JSON.stringify(this.#steps[this.#at]));
        return value;
    }

    word() { return this.#steps[this.#at][0]; }
    text(position) { return this.#value(position, "string"); }
    maybe(position) { return this.#steps[this.#at][position + 1] == null ? null : this.text(position); }
    number(position) { return this.#value(position, "number"); }
    truth(position) { return this.#value(position, "boolean"); }

    form(position) {
        const value = this.#steps[this.#at][position + 1];
        return value === null ? "null" : { string: "text", number: "number", boolean: "truth" }[typeof value];
    }
}

import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { executable, lookedUp, packageOf, present, query } from "../reader/package.mjs";
import { answerSteps, linkSteps } from "./steps.mjs";
import { support, supported } from "./support.mjs";

const root = new URL("../", import.meta.url),
    load = createRequire(import.meta.url);

export function input(content) {
    return content;
}

export function program() {
    return "tsonic-js " + JSON.parse(readFileSync(new URL("package.json", root), "utf8")).version;
}

export function runtime() {
    return fileURLToPath(new URL("dist/runtime/", root));
}

// One object per defining binding. Aliases and re-exports refer to the same object.
function declaration(ts, node) {
    const methods = [];
    const members = new Map();
    if (node && ts.isClassLike(node)) {
        for (const member of node.members) {
            if (ts.isConstructorDeclaration(member)) {
                members.set("constructor", {
                    name: "constructor",
                    form: "constructor",
                    arity: member.parameters.length,
                });
                continue;
            }
            const isStatic = member.modifiers?.some(mark => mark.kind === ts.SyntaxKind.StaticKeyword);
            const init = member.initializer;
            const fn = ts.isMethodDeclaration(member)
                ? member
                : init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))
                  ? init
                  : null;
            const field = member.name;
            if (!field) {
                continue;
            }
            const name =
                ts.isIdentifier(field) || ts.isStringLiteral(field)
                    ? field.text
                    : ts.isComputedPropertyName(field) && ts.isStringLiteral(field.expression)
                      ? field.expression.text
                      : null;
            if (name === null) {
                continue;
            }
            const form = isStatic ? "static" : "method";
            members.set(form + ":" + name, fn && { name, form, arity: fn.parameters.length });
            if (isStatic && fn) {
                methods.push(name);
            }
        }
        const base = node.heritageClauses?.[0]?.types[0]?.expression;
        if (!base && !members.has("constructor")) {
            members.set("constructor", { name: "constructor", form: "constructor", arity: 0 });
        }
        return { methods, form: "class", arity: 0, members, base: base && ts.isIdentifier(base) ? base.text : null };
    }
    if (node && (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node))) {
        // Count written slots, including defaults and rest, without executing the module.
        return { methods, form: "function", arity: node.parameters.length };
    }
    return { methods };
}

function definitions(ts, row, module) {
    const { locals, direct } = module;
    const marked = kind => row.modifiers?.some(mark => mark.kind === kind);
    const expose = marked(ts.SyntaxKind.ExportKeyword);
    function bind(name, value) {
        if (ts.isIdentifier(name)) {
            locals.set(name.text, declaration(ts, value));
            if (expose) {
                direct.set(name.text, { local: name.text });
            }
        } else {
            for (const element of name.elements) {
                if (!ts.isOmittedExpression(element)) {
                    bind(element.name);
                }
            }
        }
    }
    if (ts.isVariableStatement(row)) {
        for (const item of row.declarationList.declarations) {
            bind(item.name, item.initializer);
        }
    } else if (ts.isClassDeclaration(row) || ts.isFunctionDeclaration(row)) {
        const binding = declaration(ts, row);
        if (row.name) {
            locals.set(row.name.text, binding);
        }
        if (expose) {
            direct.set(marked(ts.SyntaxKind.DefaultKeyword) ? "default" : row.name.text, binding);
        }
    } else if (ts.isExportAssignment(row)) {
        direct.set("default", declaration(ts, row.expression));
    }
}

function statements(ts, file) {
    const module = { locals: new Map(), direct: new Map(), stars: [], namespace: { methods: [] } };
    for (const row of file.statements) {
        const from = row.moduleSpecifier?.text;
        if (ts.isExportDeclaration(row)) {
            const clause = row.exportClause;
            if (!clause) {
                module.stars.push(from);
            } else if (ts.isNamespaceExport(clause)) {
                module.direct.set(clause.name.text, { from });
            } else {
                for (const element of clause.elements) {
                    module.direct.set(element.name.text, { from, local: (element.propertyName ?? element.name).text });
                }
            }
        } else if (ts.isImportDeclaration(row) && row.importClause) {
            const { name, namedBindings } = row.importClause;
            if (name) {
                module.locals.set(name.text, { from, local: "default" });
            }
            if (!namedBindings) {
                continue;
            }
            if (ts.isNamespaceImport(namedBindings)) {
                module.locals.set(namedBindings.name.text, { from });
            } else {
                for (const item of namedBindings.elements) {
                    module.locals.set(item.name.text, { from, local: (item.propertyName ?? item.name).text });
                }
            }
        } else {
            definitions(ts, row, module);
        }
    }
    // Inherit a local base's callable slots, including its forwarded constructor.
    for (const binding of new Set([...module.locals.values(), ...module.direct.values()])) {
        const seen = new Set([binding]);
        for (
            let base = module.locals.get(binding.base);
            base?.members && !seen.has(base);
            base = module.locals.get(base.base)
        ) {
            seen.add(base);
            for (const [key, member] of base.members) {
                if (!binding.members.has(key)) {
                    binding.members.set(key, member);
                }
            }
        }
    }
    return module;
}

// Follow only dependencies that supply exports. Resolve packages with Node's import conditions.
function modules(ts, path, inputs) {
    const files = new Map();
    function read(url) {
        if (url?.protocol === "node:") {
            if (!files.has(url.href)) {
                files.set(url.href, builtin(url.href, dirname(path)));
            }
            return files.get(url.href);
        }
        if (!url || url.protocol !== "file:") {
            return null;
        }
        let file, key, text;
        try {
            const requested = fileURLToPath(url);
            file = realpathSync(requested);
            // Two spellings can name the same module. Either path can be inside the output.
            inputs.add(requested);
            key = pathToFileURL(file).href + url.search + url.hash;
            if (files.has(key)) {
                return files.get(key);
            }
            text = readFileSync(file, "utf8");
        } catch {
            return null;
        }
        const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
        if (source.parseDiagnostics.length) {
            return null;
        }
        const module = statements(ts, source),
            children = new Map();
        files.set(key, module);
        module.resolve = name => {
            if (!children.has(name)) {
                const relative =
                    name.startsWith("./") || name.startsWith("../") || name.startsWith("/") || name.startsWith("file:");
                const specifier = relative ? URL.parse(name, key) : lookedUp([name], dirname(file))[0];
                children.set(name, read(specifier && new URL(specifier)));
            }
            return children.get(name);
        };
        return module;
    }
    return read(pathToFileURL(path));
}

// Explicit names shadow stars. Within one lookup visit each (module, name) at most once.
function resolveExport(root, name) {
    const pending = [[root, name]],
        seen = new Map();
    let found;
    while (pending.length) {
        const [module, requested] = pending.pop();
        if (!module) {
            return null;
        }
        if (!seen.has(module)) {
            seen.set(module, new Set());
        }
        const names = seen.get(module);
        if (names.has(requested)) {
            continue;
        }
        names.add(requested);
        let ref = module.direct.get(requested);
        if (!ref) {
            if (requested !== "default") {
                for (const star of module.stars) {
                    pending.push([module.resolve(star), requested]);
                }
            }
            continue;
        }
        if (!ref.methods && ref.from === undefined) {
            ref = module.locals.get(ref.local);
        }
        if (!ref) {
            return null;
        }
        if (ref.from !== undefined) {
            const other = module.resolve(ref.from);
            if (!other) {
                return null;
            }
            if (ref.local !== undefined) {
                pending.push([other, ref.local]);
                continue;
            }
            ref = other.namespace;
        }
        if (found && found !== ref) {
            return null;
        }
        found = ref;
    }
    return found;
}

function sourceModule(path, inputs) {
    return modules(load("typescript"), path, inputs);
}

export function exported(path) {
    const inputs = new Set();
    const names = exportedNames(sourceModule(path, inputs));
    return { names, files: [...inputs] };
}

function exportedNames(root) {
    const names = new Set(),
        visited = new Set([root]);
    for (const module of visited) {
        if (!module) {
            return [];
        }
        for (const name of module.direct.keys()) {
            if (name !== "default") {
                names.add(name);
            }
        }
        for (const star of module.stars) {
            visited.add(module.resolve(star));
        }
    }
    const result = [];
    for (const name of names) {
        if (name.includes("#")) {
            continue;
        }
        const binding = resolveExport(root, name);
        if (!binding) {
            continue;
        }
        result.push(name);
        for (const method of binding.methods) {
            result.push(name + "#" + method);
        }
    }
    return result;
}

const urlOf = path => encodeURI(path.replaceAll("\\", "/")).replaceAll("?", "%3F").replaceAll("#", "%23");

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

// Only the built-in namespace can be inspected in this process. Never
// import a path supplied by a package, and never invoke a class getter.
const hostExports = `import { readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
const url = JSON.parse(readFileSync(0, "utf8"));
const entries = [];
if (url.startsWith("node:") && isBuiltin(url)) {
    const host = await import(url);
    for (const [name, value] of Object.entries(host)) {
        const fields = typeof value === "function" ? Object.getOwnPropertyDescriptors(value) : {};
        const methods = Object.keys(fields).filter(key => typeof fields[key].value === "function");
        entries.push([name, { methods }]);
    }
}
process.stdout.write(JSON.stringify(entries));`;

function builtin(url, folder) {
    const direct = new Map(query(hostExports, url, folder));
    return direct.size === 0 ? null : { direct, stars: [], namespace: { methods: [] } };
}

// How a module in `folder` imports the native files of libraries: by the name of the package, because npm can put the library
// elsewhere when the program is installed, or by the path if Node finds another file or none with this name.
export function named(folder, paths) {
    if (paths.length === 0) {
        return [];
    }
    const files = paths.map(path => realpathSync(path));
    const names = files.map(file => {
        const owner = packageOf(file);
        return owner === null ? null : urlOf(join(owner.name, relative(owner.folder, file)));
    });
    const found = lookedUp(
        names.map(name => name ?? ""),
        folder,
    );
    return files.map((file, position) =>
        executable(found[position]) === file ? names[position] : pathTo(folder, file),
    );
}

// A local JavaScript implementation supplies a shape even when it has adjacent types.
// All modules of one package share the same snapshot, including files reached by re-exports.
function addShapes(folder, modules, uses, inputs) {
    const { contentOf, digest } = load("../reader/homes.mjs");
    const packages = new Map();
    for (const [runtime, group] of Map.groupBy(uses, row => row.library.runtime)) {
        const libraries = group.map(row => row.library);
        const { source, from, native, types } = libraries[0];
        const files = new Set();
        const root = sourceModule(runtime, files);
        const names = new Set(group.flatMap(row => row.names));
        let home = modules.find(row => row.libraries.includes(libraries[0]));
        if (!home) {
            const module = relative(from, runtime).replaceAll("\\", "/");
            home = {
                instance: "js-native-" + digest(relative(folder, from).replaceAll("\\", "/"), module),
                module,
                native,
                libraries,
                origin: { folder: from, files: [], sources: [] },
                links: [],
                items: [],
                refers: [],
                passes: [],
                omitted: [],
                facts: [],
            };
            modules.push(home);
        }
        const { instance, module, origin, links } = home;
        home.bindings ??= [];
        for (const name of names) {
            const value = resolveExport(root, name);
            if (!value?.form) {
                continue;
            }
            const access = { source, types, files: new Set([runtime]), module: native, how: "named", name };
            function add(owner, name, { form, arity }) {
                const id = digest("binding", instance, module, owner, name, form);
                home.bindings.push({ id, owner, name, form, arity });
                if (form !== "class") {
                    links.push({ id, name, kind: "native", form, access });
                }
            }
            add(null, name, value);
            for (const member of value.members?.values() ?? []) {
                if (member) {
                    add(name, member.name, member);
                }
            }
        }
        if (!packages.has(instance)) {
            packages.set(instance, { origin, sources: new Set(origin.sources) });
        }
        const { sources } = packages.get(instance);
        for (const file of files) {
            inputs.add(file);
            sources.add(relative(origin.folder, file));
        }
    }
    for (const state of packages.values()) {
        state.origin.sources = [...state.sources].sort();
        state.content = contentOf(state.origin);
    }
    for (const row of modules) {
        const state = packages.get(row.instance);
        if (state) {
            row.origin = state.origin;
            row.content = state.content;
        }
    }
}

// The installed command and its first build use one description and one resolution of emitted imports.
export function readLibraries(folder, requests, members, inputs) {
    const { findAll } = load("../reader/find.mjs");
    const found = findAll(requests, inputs);
    const uses = requests
        .map(({ names }, position) => ({ library: found[position], names }))
        .filter(row => row.library.found);
    const typed = uses.filter(row => row.library.types !== null);
    const modules =
        typed.length === 0
            ? []
            : supported(load("../reader/describe.mjs").describe(folder, typed, members, inputs), support);
    addShapes(
        folder,
        modules,
        uses.filter(row => row.library.source != null),
        inputs,
    );
    // Reject a requested, unsupported export at the import itself. A bad
    // sibling in the same package cannot hide a usable name.
    const answers = found.map((library, index) => {
        if (!library.found) {
            return library;
        }
        const home = modules.find(row => row.libraries.includes(library));
        const absent = home.omitted.find(
            item =>
                item.owner === null &&
                requests[index].names.includes(item.name) &&
                !home.bindings?.some(binding => binding.owner === null && binding.name === item.name),
        );
        return absent ? { found: false, reason: absent.reason } : library;
    });
    return { modules, found: answers };
}

export function libraryLinks(folder, requests, sites, modules, inputs = new Set()) {
    if (modules.length === 0) {
        return [];
    }
    const { loadsFrom } = load("../reader/find.mjs"),
        { contentOf } = load("../reader/homes.mjs");
    const selected = new Set(sites.map(site => site.id)),
        imports = [],
        files = new Set();
    for (const row of modules) {
        for (const link of row.links) {
            if (!selected.has(link.id) || !link.access) {
                continue;
            }
            if (link.access.source) {
                files.add(link.access.source);
            } else {
                imports.push(link.access.module);
            }
        }
    }
    const installed = loadsFrom(folder, imports),
        sources = new Map();
    const loads = access => {
        if (!access.source) {
            return installed(access);
        }
        const { source, types, files } = access;
        try {
            if (
                files.size !== 1 ||
                !files.has(realpathSync(source)) ||
                (types !== null && realpathSync(source.slice(0, -3) + ".d.ts") !== types)
            ) {
                return false;
            }
            if (access.how !== "named") {
                return true;
            }
            if (!sources.has(source)) {
                sources.set(source, sourceModule(source, inputs));
            }
            return !!resolveExport(sources.get(source), access.name);
        } catch {
            return false;
        }
    };
    const dependencies = [
        ...new Set(requests.filter(row => row.instance !== "project" && files.has(row.source)).map(row => row.source)),
    ];
    const locations = new Map();
    const path = file => {
        if (!locations.size && dependencies.length) {
            const names = named(folder, dependencies);
            dependencies.forEach((source, i) => locations.set(source, names[i]));
        }
        return locations.get(file) ?? pathTo(folder, file);
    };
    return linkSteps(sites, modules, { loads, path, contentOf });
}

// Only the installed compiler can supply the operations of its own source package.
export function hostFingerprint(source) {
    return createHash("sha256").update(source).digest("hex");
}

export function* hostSteps(row, from) {
    const { id, name, declaringClass, constructs, method, plain } = row;
    if (method && !plain) {
        yield ["function", id, "native", "", "object", name];
        return;
    }
    yield ["function", id, constructs ? "native new" : "native", from, "named", declaringClass ?? name];
    if (declaringClass !== null && !constructs) {
        yield ["static", name];
    }
}

function compilerAssignments(folder, inputs) {
    const file = join(folder, "package.json");
    if (!existsSync(file)) {
        return null;
    }
    inputs.add(file);
    const pkg = JSON.parse(readFileSync(file, "utf8"));
    if (pkg.name !== "tsonic-js" || pkg.private !== true) {
        return null;
    }
    const assigned = pkg.tsonicCompilerHosts;
    if (assigned === null || typeof assigned !== "object") {
        return null;
    }
    return assigned;
}

function verifiedHost(folder, module, host, inputs) {
    const source = join(folder, "src", module);
    inputs.add(source);
    return existsSync(source) && hostFingerprint(readFileSync(source)) === host.fingerprint;
}

function* compilerLinks(folder, output, sites, inputs) {
    if (!folder || !sites.some(site => site.instance === "project")) {
        return;
    }
    const assigned = compilerAssignments(folder, inputs);
    if (!assigned) {
        return;
    }
    const record = fileURLToPath(new URL("dist/compiler/hosts.json", root));
    inputs.add(record);
    const hosts = new Map(JSON.parse(readFileSync(record, "utf8")));
    const verified = new Map();
    for (const { id, instance, module, name } of sites) {
        const host = hosts.get(module);
        if (instance !== "project" || !host || assigned[module] !== host.role) {
            continue;
        }
        if (!verified.has(module)) {
            verified.set(module, verifiedHost(folder, module, host, inputs));
        }
        if (!verified.get(module)) {
            continue;
        }
        const row = host.operations.find(item => item.id === id && item.name === name);
        if (!row) {
            continue;
        }
        const file = fileURLToPath(
            new URL(host.role === "platform" ? "dist/compiler/platform.mjs" : "command/reader.mjs", root),
        );
        inputs.add(file);
        yield* hostSteps(row, pathTo(output, file));
    }
}

export class Reader {
    #project;
    #uses = [];
    #inputs = new Set();
    #members = [];
    #sites = [];
    #modules = [];
    #steps = [];
    #at = -1;

    use(instance, folder, specifier, source = null) {
        this.#uses.push({ instance, folder, specifier, source, names: [] });
    }
    name(name) {
        this.#uses.at(-1).names.push(name);
    }
    member(name) {
        this.#members.push(name);
    }

    read(folder) {
        this.#project = folder;
        const { modules, found } = readLibraries(folder, this.#uses, this.#members, this.#inputs);
        this.#modules = modules;
        this.#start(answerSteps(this.#modules, found));
    }

    site(id, instance, module, name) {
        this.#sites.push({ id, instance, module, name });
    }

    link(folder) {
        this.#start(libraryLinks(folder, this.#uses, this.#sites, this.#modules, this.#inputs));
        if (this.#steps.at(-1)?.[0] === "refuse") {
            return;
        }
        this.#steps.push(...compilerLinks(this.#project, folder, this.#sites, this.#inputs));
        for (const input of this.#inputs) {
            this.#steps.push(["inputFile", input]);
        }
    }

    #start(steps) {
        this.#steps = [...steps];
        this.#at = -1;
    }

    steps() {
        return this.#steps;
    }

    next() {
        this.#at += 1;
        return this.#at < this.#steps.length;
    }

    #value(position, form) {
        const value = this.#steps[this.#at][position + 1];
        if (typeof value !== form) {
            throw new Error("Expected a " + form + " at " + position + " of " + JSON.stringify(this.#steps[this.#at]));
        }
        return value;
    }

    word() {
        return this.#steps[this.#at][0];
    }
    text(position) {
        return this.#value(position, "string");
    }
    maybe(position) {
        return this.#steps[this.#at][position + 1] == null ? null : this.text(position);
    }
    number(position) {
        return this.#value(position, "number");
    }
    truth(position) {
        return this.#value(position, "boolean");
    }

    form(position) {
        const value = this.#steps[this.#at][position + 1];
        return value === null ? "null" : { string: "text", number: "number", boolean: "truth" }[typeof value];
    }
}

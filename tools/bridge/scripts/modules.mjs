export function requireModule(name) {
    if (
        typeof name !== "string" ||
        !name.split("/").every(part => /^[\p{ID_Start}_][\p{ID_Continue}-]*$/u.test(part))
    ) {
        throw Error("invalid module path " + String(name));
    }
}

function requireMapping(mapping, name) {
    if (!mapping || typeof mapping !== "object" || ![Object.prototype, null].includes(Object.getPrototypeOf(mapping))) {
        throw Error("Expected consumer " + name + " by module");
    }
}

export function validateSources({ sources = {}, readers = {}, internal = [] }) {
    requireMapping(sources, "sources");
    requireMapping(readers, "readers");
    for (const [name, destination] of Object.entries(readers)) {
        requireModule(name);
        requireModule(destination);
    }
    const seen = new Set();
    for (const [name, path] of Object.entries(sources)) {
        requireModule(name);
        if (typeof path !== "string" || !/^[^./\\]+\.ts$/u.test(path.split("/").at(-1))) {
            throw Error("Expected shared Tsonic source for " + name);
        }
        if (seen.has(path)) {
            throw Error("Repeated consumer source " + path);
        }
        seen.add(path);
    }
    if (!Array.isArray(internal) || new Set(internal).size !== internal.length) {
        throw Error("Expected distinct internal modules");
    }
    for (const name of internal) {
        requireModule(name);
    }
}

export function packageModules(shared, operations, { sources = new Map(), readers = {}, internal = [] }) {
    const destinations = new Map(Object.entries(readers));
    const selected = new Map();
    for (const [index, row] of operations.entries()) {
        const path = row.parts.join("/");
        if (!selected.has(path)) {
            selected.set(path, []);
        }
        selected.get(path).push([index, row]);
    }
    for (const path of destinations.keys()) {
        if (!selected.has(path)) {
            throw Error("Unknown reader module " + path);
        }
    }
    const groups = new Map();
    const first = new Set(),
        occupied = new Set();
    function reserve(name) {
        const key = name.normalize("NFC").toLowerCase();
        if (occupied.has(key)) {
            throw Error("Conflicting consumer module " + name);
        }
        occupied.add(key);
        first.add(key.split("/")[0]);
    }
    for (const [path, rows] of selected) {
        const name = destinations.get(path) ?? path;
        reserve(name);
        groups.set(name, rows);
    }
    for (const [name, contents] of sources) {
        reserve(name);
        shared.set("src/" + name + ".ts", contents);
    }
    for (const name of internal) {
        if (!groups.has(name) && !sources.has(name)) {
            throw Error("Unknown internal module " + name);
        }
    }
    let folder = "wire";
    for (let suffix = 1; first.has(folder); suffix++) {
        folder = "wire" + suffix;
    }
    return { support: folder, groups };
}

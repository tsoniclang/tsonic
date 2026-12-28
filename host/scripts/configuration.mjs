function component(text) {
    if (typeof text !== "string" || !text.length || !text.isWellFormed()) throw Error("Invalid service name");
    const bytes = Buffer.from(text);
    return bytes.length + "_" + bytes.toString("hex");
}

export function configuration(inputs) {
    const { identity, version, instance, prefix, systems, consumers } = inputs;
    if (typeof instance !== "string" || !instance.length) throw Error("Missing checked package instance");
    if (typeof prefix !== "string" || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(prefix)) throw Error("Invalid symbol prefix");
    if (!Array.isArray(systems) || !systems.length || systems.some(name => !["linux", "macos"].includes(name))) {
        throw Error("Expected archive systems");
    }
    if (!Array.isArray(consumers) || !consumers.length || consumers.some(name => !["csharp", "mojo"].includes(name))) {
        throw Error("Expected consumer targets");
    }
    const scope = component(identity) + component(version);
    const role = name => prefix + "_v2_" + name + "_" + scope;
    const entry = parts => role("entry") + parts.map(component).join("");
    const symbols = { entry, take: role("take"), release: role("release") };
    const archive = "lib" + role("archive") + ".a";
    const archives = Object.fromEntries(systems.map(name => [name, "lib/" + name + "/" + archive]));
    return { ...inputs, symbols, archive, archives };
}

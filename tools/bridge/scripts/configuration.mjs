function component(text) {
    if (typeof text !== "string" || !text.length || !text.isWellFormed()) {
        throw Error("Invalid service name");
    }
    const bytes = Buffer.from(text);
    return bytes.length + "_" + bytes.toString("hex");
}

export function validateOptions(inputs) {
    const { prefix, systems, consumers } = inputs;
    if (typeof prefix !== "string" || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(prefix)) {
        throw Error("Invalid symbol prefix");
    }
    if (!Array.isArray(systems) || !systems.length || systems.some(name => !["linux", "macos"].includes(name))) {
        throw Error("Expected archive systems");
    }
    if (!Array.isArray(consumers) || !consumers.length || consumers.some(name => !["csharp", "mojo"].includes(name))) {
        throw Error("Expected consumer targets");
    }
    if (new Set(systems).size !== systems.length || new Set(consumers).size !== consumers.length) {
        throw Error("Repeated archive system or consumer");
    }
    if (typeof inputs.consumerPackage !== "string" || !inputs.consumerPackage.length) {
        throw Error("Missing package name");
    }
    if (
        typeof inputs.provider !== "string" ||
        !/^[^:/\s\\\0]+:$/u.test(inputs.provider) ||
        !inputs.provider.isWellFormed()
    ) {
        throw Error("Invalid provider prefix");
    }
}

export function configuration(inputs) {
    const { identity, version, instance, prefix, systems } = inputs;
    if (typeof instance !== "string" || !instance.length) {
        throw Error("Missing checked package instance");
    }
    validateOptions(inputs);
    const archiveKey = "library";
    const scope = component(identity) + component(version);
    const role = name => prefix + "_v2_" + name + "_" + scope;
    const entry = parts => role("entry") + parts.map(component).join("");
    const symbols = { entry, take: role("take"), release: role("release"), finish: role("finish") };
    const archive = "lib" + role("archive") + ".a";
    if (Buffer.byteLength(archive) + 4 > 255) {
        throw Error("Archive basename exceeds host limit");
    }
    const archives = Object.fromEntries(systems.map(name => [name, "lib/" + name + "/" + archive]));
    return { ...inputs, symbols, archive, archives, archiveKey, supportThread: "any" };
}

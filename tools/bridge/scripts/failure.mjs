// Public kind values follow common's failure vocabulary. Code tags follow the checked union.
const lastKind = 22;

function alternatives(shape, expected) {
    const families = shape.parts.map(part => part.shape.family);
    if (shape.family !== "union" || families.length !== expected.length || !expected.every(f => families.includes(f))) {
        throw Error("Incompatible failure.host union, expected " + expected.join(" | "));
    }
    return families;
}

export function failureLayout({ roles, read, required }) {
    if (!Array.isArray(roles)) {
        throw Error("Missing checked roles");
    }
    if (!roles.length) {
        if (required) {
            throw Error("Missing checked failure.host role");
        }
        return null;
    }
    if (roles.some(role => role?.key !== "failure.host")) {
        throw Error("Unknown checked role");
    }
    if (roles.length !== 1) {
        throw Error("Duplicate failure.host role");
    }
    const [{ inputs, result }] = roles;
    if (!Array.isArray(inputs) || inputs.length !== 4) {
        throw Error("Expected four inputs for failure.host");
    }
    const [kind, code, message, place] = inputs.map(id => read(id, "failure.host input"));
    if (
        message.family !== "string" ||
        place.family !== "string" ||
        read(result, "failure.host result").family !== "never"
    ) {
        throw Error("Expected failure.host text, text and never");
    }
    alternatives(kind, ["uint32", "null"]);
    const cases = alternatives(code, ["int32", "string", "null"]);
    return { lastKind, absent: cases.indexOf("null"), text: cases.indexOf("string"), number: cases.indexOf("int32") };
}

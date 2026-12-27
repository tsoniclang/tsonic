const parts = value => typeof value === "object" && value !== null;

// The places where two JSON values differ.
export function differences(expected, found, at = "") {
    if (!parts(expected) || !parts(found) || Array.isArray(expected) !== Array.isArray(found)) {
        return expected === found ? [] : [{ at, expected, found }];
    }
    const names = new Set([...Object.keys(expected), ...Object.keys(found)]);
    return [...names].flatMap(name =>
        differences(expected[name], found[name], at === "" ? name : at + "." + name));
}

export function complaints(expected, found) {
    return differences(expected, found).map(described);
}

function described({ at, expected, found }) {
    return at + ": " + JSON.stringify(expected) + " expected, " + JSON.stringify(found) + " found";
}

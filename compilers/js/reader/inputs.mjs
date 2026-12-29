export const isName = name => /^[A-Za-z_$][\w$]*$/.test(name) && !name.startsWith("__");

// The words that the language does not take as the name of a declaration or of an input.
const reserved = new Set(
    `do if in for let new try var case else enum eval null this true void with await break catch class const false super throw while
    yield delete export import public return static switch typeof default extends finally package private continue debugger function arguments interface
    protected implements instanceof`.split(/\s+/),
);

export const isReserved = name => reserved.has(name);

// A name for a declaration or an input: the same one, or one with `_` in front of it if it is a reserved word or taken.
export function freeName(name, taken) {
    let free = isReserved(name) ? "_" + name : name;
    while (free !== name && taken(free)) {
        free = "_" + free;
    }
    return free;
}

// The names and the ids of the declarations of a package.
// Design: LLD 06 section 4.

// The words that Tsonic does not allow as a name.
const reserved =
    "arguments await break case catch class const continue debugger default delete do else enum eval export extends false finally for " +
    "function if implements import in instanceof interface let new null package private protected public return static super switch this throw true " +
    "try typeof var void while with yield";

// The spelling of the library, with `_` behind a word that is reserved here.
export function freeName(name: string): string {
    return has(reserved.split(" "), name) ? `${name}_` : name;
}

export function has(words: Slice<string>, word: string): boolean {
    for (const other of words) {
        if (other === word) {
            return true;
        }
    }
    return false;
}

// The id of an overload. The signature is part of it, so two overloads have two ids. `form` tells apart what one of them is described as.
export function functionId(module: string, signature: string, form: string): string {
    return `${module}#${signature}#${form}`;
}

// A module `__init__` is the package itself.
export function modulePath(folder: string, name: string): string {
    return name === "__init__" ? folder : `${folder}.${name}`;
}

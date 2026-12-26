// Package instance reserved by the command for assembly descriptions.
export const assemblyInstance = "net11.0";

export function className(module: string): string {
    let name = "";
    for (const code of module) {
        const digit = code >= 48 && code <= 57;
        const letter = code >= 65 && code <= 90 || code >= 97 && code <= 122;
        if (name.isEmpty && digit) { name = "_"; }
        name += digit || letter || code === 95 ? string.fromCode(code) ?? "_" : "_";
    }
    if (name.isEmpty) { throw new Error("Missing native module name"); }
    const words = " abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while ";
    return words.contains(" " + name + " ") ? "@" + name : name;
}


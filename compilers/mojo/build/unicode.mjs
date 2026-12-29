// Writes `runtime/text/unicode.mojo` from the tables of the shared compiler:
//   node build/unicode.mjs
// A character is three bytes with seven bits each, so every table is a text of ASCII in static memory, and a search reads it in place.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const { unicode, version } = await import(new URL("../scripts/unicode.mjs", import.meta.resolve("@tsonic/host/build")));
export const file = fileURLToPath(new URL("../runtime/text/unicode.mojo", import.meta.url));

const three = code => String.fromCharCode(code >> 14, (code >> 7) & 127, code & 127);
const ranges = rows => rows.map(([first, last]) => three(first) + three(last)).join("");
// A character and the one to three characters that it becomes. Nothing becomes the character 0.
const changes = rows => rows.map(([code, to]) => [code, ...to, 0, 0].slice(0, 4).map(three).join("")).join("");
const literal = text =>
    '"' +
    text.replace(/["\\\x00-\x1f\x7f]/g, found =>
        found === '"' ? '\\"' : found === "\\" ? "\\\\" : "\\x" + found.charCodeAt(0).toString(16).padStart(2, "0"),
    ) +
    '"';

// `|0Lu=12,34`: the kind, the name, where its ranges begin and how many they are.
function names(tables) {
    const starts = [],
        rows = [];
    let count = 0;
    for (const set of tables.sets) {
        starts.push(count);
        count += set.length;
    }
    for (const [kind, table] of [tables.categories, tables.properties, tables.scripts, tables.extensions].entries()) {
        for (const [name, set] of table) {
            rows.push(`|${kind}${name}=${starts[set]},${tables.sets[set].length}`);
        }
    }
    return rows.join("") + "|";
}

export function source() {
    const tables = unicode();
    return `# Tables of Unicode ${version}. \`node build/unicode.mjs\` writes this file.

comptime spaces: StaticString = ${literal(ranges(tables.whiteSpace))}
comptime cased: StaticString = ${literal(ranges(tables.cased))}
comptime ignorable: StaticString = ${literal(ranges(tables.ignorable))}
comptime upper: StaticString = ${literal(changes(tables.upper))}
comptime lower: StaticString = ${literal(changes(tables.lower))}
comptime folding: StaticString = ${literal(tables.folding.map(row => row.map(three).join("")).join(""))}
comptime sets: StaticString = ${literal(ranges(tables.sets.flat()))}
comptime names: StaticString = ${literal(names(tables))}


${lookups}${conversions}${properties}`;
}

const lookups = `def codeat(table: StaticString, at: Int) -> UInt32:
    """The character that begins at a byte of a table."""
    var bytes = table.as_bytes()
    # Every encoded scalar occupies three bytes in the generated table.
    return UInt32(bytes.unsafe_get(at)) << 14 | UInt32(bytes.unsafe_get(at + 1)) << 7 | UInt32(bytes.unsafe_get(at + 2))


def rowof(table: StaticString, code: UInt32, start: Int, count: Int, width: Int) -> Int:
    """The byte where the last row begins whose first character is not greater, or -1. A row has \`width\` bytes."""
    var low = 0
    var high = count
    while low < high:
        var middle = (low + high) // 2
        if codeat(table, start + middle * width) <= code:
            low = middle + 1
        else:
            high = middle
    return start + (low - 1) * width if low > 0 else -1


def within(table: StaticString, code: UInt32, start: Int, count: Int) -> Bool:
    """Whether one of the ranges has the character."""
    var row = rowof(table, code, start, count, 6)
    return row >= 0 and code <= codeat(table, row + 3)


def whitespace(code: UInt32) -> Bool:
    """White_Space: 25 characters."""
    return within(spaces, code, 0, spaces.byte_length() // 6)


def casedcode(code: UInt32) -> Bool:
    """Cased, for the final sigma."""
    return within(cased, code, 0, cased.byte_length() // 6)


def ignorablecode(code: UInt32) -> Bool:
    """Case_Ignorable, for the final sigma."""
    return within(ignorable, code, 0, ignorable.byte_length() // 6)


`;
const conversions = `def changed(table: StaticString, code: UInt32, mut into: List[UInt32]):
    var row = rowof(table, code, 0, table.byte_length() // 12, 12)
    if row < 0 or codeat(table, row) != code:
        into.append(code)
        return
    for part in range(1, 4):
        var other = codeat(table, row + part * 3)
        if other != 0:
            into.append(other)


def uppercode(code: UInt32, mut into: List[UInt32]):
    """Adds the full upper case of the character: one to three."""
    changed(upper, code, into)


def lowercode(code: UInt32, mut into: List[UInt32]):
    """The same for the lower case, without the rule for the final sigma."""
    changed(lower, code, into)


def foldcode(code: UInt32) -> UInt32:
    """The character that stands for all that are the same with the flag \`i\`."""
    if code < 128:
        return code - 32 if 97 <= code <= 122 else code
    var row = rowof(folding, code, 0, folding.byte_length() // 6, 6)
    return codeat(folding, row + 3) if row >= 0 and codeat(folding, row) == code else code


`;
const properties = `struct PropertySet(ImplicitlyCopyable, RegisterPassable):
    """The ranges of a property in \`sets\`: where they begin and how many they are."""

    var start: Int
    var count: Int

    def __init__(out self, start: Int, count: Int):
        self.start = start
        self.count = count

    def has(self, code: UInt32) -> Bool:
        return within(sets, code, self.start * 6, self.count)


def propertyset(kind: Int, name: String) -> Optional[PropertySet]:
    """The set of a name, or nothing if this kind does not have it. The kind is 0 for a category, 1 for a property, 2 for a script, 3 for the scripts that use it."""
    var bytes = names.as_bytes()
    var found = names.find(String("|", kind, name, "="))
    if not found:
        return None
    var at = found.value() + name.byte_length() + 3
    var start = 0
    var number = 0
    # Each generated property entry ends with a vertical bar.
    while bytes.unsafe_get(at) != 124:
        var digit = Int(bytes.unsafe_get(at))
        if digit == 44:
            start = number
            number = 0
        else:
            number = number * 10 + digit - 48
        at += 1
    return PropertySet(start, number)
`;

if (import.meta.main) {
    writeFileSync(file, source());
}

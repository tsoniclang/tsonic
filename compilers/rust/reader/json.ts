const kinds: string[6] = ["null", "array", "object", "string", "number", "boolean"];

// Collects the rows of a document in the order of the text. Each name and each text is stored once.
class Table {
    words: string[];
    places: Map<string, uint32>;
    names: uint32[];
    texts: uint32[];
    forms: uint8[];
    ends: uint32[];

    constructor() {
        this.words = [];
        this.places = new Map<string, uint32>();
        this.names = [];
        this.texts = [];
        this.forms = [];
        this.ends = [];
    }

    private word(this: mut<Table>, text: string): uint32 {
        const known = this.places.get(text);
        if (known !== null) {
            return known;
        }
        const place = this.words.len();
        this.words.push(text);
        this.places.set(text, place);
        return place;
    }

    count(): uint32 {
        return this.ends.len();
    }

    // Adds a value. `close` moves its end behind the last value in it.
    add(this: mut<Table>, name: string, text: string, kind: string): void {
        const first = this.word(name);
        const second = this.word(text);
        this.names.push(first);
        this.texts.push(second);
        let form: uint8 = 0;
        for (let i: uint32 = 0; i < kinds.len(); i += 1) {
            if (kinds[i] === kind) {
                form = uint8(i);
            }
        }
        this.forms.push(form);
        this.ends.push(this.ends.len() + 1);
    }

    close(this: mut<Table>, row: uint32): void {
        this.ends[row] = this.ends.len();
    }

    finish(this: owned<Table>): Json {
        const { words, names, texts, forms, ends } = move(this);
        return new Json(move(words), move(names), move(texts), move(forms), move(ends));
    }
}

/** A JSON document. Handle zero denotes an absent field. Other handles are one-based positions in the order of the text. */
export class Json {
    /** Every name and text of the document, once. */
    readonly words: string[];
    /** For each row the position of its name in `words`. */
    readonly names: uint32[];
    /** For each row the position of its text in `words`. */
    readonly texts: uint32[];
    /** For each row null, array, object, string, number or boolean as 0 to 5. */
    readonly forms: uint8[];
    /** For each row the position after the last row in it. */
    readonly ends: uint32[];
    readonly root: uint32;

    constructor(
        words: owned<string[]>,
        names: owned<uint32[]>,
        texts: owned<uint32[]>,
        forms: owned<uint8[]>,
        ends: owned<uint32[]>,
    ) {
        this.root = ends.len() > 0 ? 1 : 0;
        this.words = move(words);
        this.names = move(names);
        this.texts = move(texts);
        this.forms = move(forms);
        this.ends = move(ends);
    }

    /** The name of a field, empty for the root and for elements of a list. */
    key(id: uint32): string {
        return id === 0 ? "" : this.words[this.names[id - 1]];
    }
    /** The text of a string, a number or a truth value. Empty for the others. */
    text(id: uint32): string {
        return id === 0 ? "" : this.words[this.texts[id - 1]];
    }
    /** One of null, array, object, string, number and boolean. */
    kind(id: uint32): string {
        return id === 0 ? "" : kinds[uint32(this.forms[id - 1])];
    }
    /** The first value in a list or an object. Zero if there is none. */
    first(id: uint32): uint32 {
        return id !== 0 && id < this.ends[id - 1] ? id + 1 : 0;
    }
    /** The value after a child in the same list or object. Zero after the last one. */
    next(id: uint32, child: uint32): uint32 {
        const last = this.ends[child - 1];
        return last < this.ends[id - 1] ? last + 1 : 0;
    }
    /** The field with a name. Zero if it is absent. */
    get(id: uint32, name: string): uint32 {
        for (let child = this.first(id); child !== 0; child = this.next(id, child)) {
            if (this.key(child) === name) {
                return child;
            }
        }
        return 0;
    }
    /** The text of a field. Empty if it is absent. */
    field(id: uint32, name: string): string {
        return this.text(this.get(id, name));
    }
    /** All values directly in a list or an object, in the order of the text. */
    children(id: uint32): uint32[] {
        let result: uint32[] = [];
        for (let child = this.first(id); child !== 0; child = this.next(id, child)) {
            result.push(child);
        }
        return move(result);
    }
}

// The reader uses none of these fields of an item.
const unread: string[4] = ["links", "stability", "const_stability", "deprecation"];

// Whether a field of an item is left out. Of the documentation only a safety condition has a meaning for a call.
function leftOut(name: string, text: string): boolean {
    for (const field of unread) {
        if (field === name) {
            return true;
        }
    }
    return name === "docs" && !text.contains("# Safety");
}

/**
 * The document of the rows of a tool: name, text, kind and the end in rows, from a position on. In a document of Rustdoc
 * the fields of an item that the reader never uses are left out.
 */
export function jsonOf(rows: string[], base: uint32, rustdoc: boolean): Json {
    let table = new Table();
    let open: uint32[] = [];
    let ends: uint32[] = [];
    let part = "";
    let field = "";
    for (let i = base; i < rows.len(); i += 4) {
        const row = (i - base) / 4;
        while (ends.len() !== 0 && ends[ends.len() - 1] <= row) {
            table.close(open.remove(open.len() - 1));
            ends.remove(ends.len() - 1);
        }
        const end = rows.len() - i < 4 ? null : parseUint32(rows[i + 3]);
        if (end === null || end <= row) {
            throw new Error("Invalid JSON extent");
        }
        const depth = open.len();
        const text: borrow<string> = rows[i + 1];
        if (depth === 1) {
            part = rows[i];
        } else if (rustdoc && part === "index" && depth === 3) {
            field = rows[i];
            if (leftOut(field, text)) {
                i = base + (end - 1) * 4;
                continue;
            }
        } else if (rustdoc && part === "index" && depth === 4 && field === "span" && rows[i] !== "filename") {
            i = base + (end - 1) * 4;
            continue;
        }
        open.push(table.count());
        ends.push(end);
        const name: borrow<string> = rows[i];
        const kind: borrow<string> = rows[i + 2];
        table.add(name, text, kind);
    }
    while (open.len() !== 0) {
        table.close(open.remove(open.len() - 1));
    }
    return move(table).finish();
}

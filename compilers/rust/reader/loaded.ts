import { Crate, Library } from "./links";
import { Document } from "./document";
import { Homes } from "./homes";
import { Json } from "./json";

const fields: uint32 = 7;

/** Empty if the rows of the tool hold a document. Otherwise the reason why there is none. */
export function refusal(rows: string[]): string {
    if (rows.len() < fields || !rows[0].isEmpty()) {
        return rows.len() === 0 ? "missing documentation" : rows[0];
    }
    const count = parseUint32(rows[3]);
    return count === null || count > rows.len() - fields ? "invalid input file count" : "";
}

/** One inspected crate with its identity, its input files and its public paths. */
export class Loaded {
    readonly instance: string;
    readonly content: string;
    readonly crate: Crate | null;
    files: string[];
    readonly doc: Document;
    homes: Homes;
    /** The aliases of this crate are in the tables of the reader. */
    indexed: boolean;

    constructor(rows: owned<string[]>, root: string) {
        this.instance = rows[1];
        this.content = rows[2];
        this.crate = rows[4].isEmpty() ? null : new Crate(rows[4], rows[5], rows[6]);
        const offset = fields + (parseUint32(rows[3]) ?? 0);
        this.files = [];
        for (let i = fields; i < offset; i += 1) {
            this.files.push(rows[i]);
        }
        const doc = new Document(new Json(move(rows), offset));
        this.homes = new Homes(doc, root);
        this.doc = move(doc);
        this.indexed = false;
    }

    /** A new result for one module of this crate, with the identity of the crate. */
    library(module: string): Library {
        let lib = new Library(module);
        lib.instance = this.instance;
        lib.content = this.content;
        lib.crate = this.crate;
        return move(lib);
    }
}

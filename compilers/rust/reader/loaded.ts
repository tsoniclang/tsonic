import { Crate, Library } from "./links";
import { Document } from "./document";
import { Homes } from "./homes";
import { Json } from "./json";

/** The package that a document is about. */
export class Origin {
    instance(content: string): string {
        const source = this.identity + "#" + content;
        const crate = this.crate;
        if (crate === null) {
            return "project@" + source;
        }
        return this.identity === crate.name ? source : crate.name + "@" + source;
    }

    /** The identity of the package for Cargo. */
    readonly identity: string;
    /** Null for the native files of an application, which are no crate of their own. */
    readonly crate: Crate | null;
    /** The folder for relative names of source files in the document. */
    readonly base: string;

    constructor(identity: string, crate: Crate | null, base: string) {
        this.identity = identity;
        this.crate = crate;
        this.base = base;
    }
}

/** The document of one crate with everything that the reader needs about its inspection. */
export class Inspected {
    readonly origin: Origin;
    /** The input files. A change of one of them can change the document. */
    files: string[];
    /** The digest of the document. */
    readonly content: string;
    json: Json;

    constructor(origin: owned<Origin>, files: owned<string[]>, content: string, json: owned<Json>) {
        this.origin = move(origin);
        this.files = move(files);
        this.content = content;
        this.json = move(json);
    }
}

/** Where the reader gets the document of a crate. The command supplies it. */
export interface Documents {
    /**
     * The document of a crate that a package uses by a name, of the standard library, or of the native files of the
     * application if there are modules. A text says why there is none.
     */
    document(this: mut<this>, folder: string, alias: string, producer: string, modules: string[]): Inspected | string;
}

/** One inspected crate with its identity, its input files and its public paths. */
export class Loaded {
    readonly instance: string;
    readonly content: string;
    readonly crate: Crate | null;
    /** The folder for relative names of source files in the document. */
    readonly base: string;
    files: string[];
    readonly doc: Document;
    homes: Homes;
    /** The aliases of this crate are in the tables of the reader. */
    indexed: boolean;

    constructor(inspected: owned<Inspected>, root: string) {
        const { origin, files, content, json } = move(inspected);
        this.instance = origin.instance(content);
        this.content = content;
        this.crate = origin.crate;
        this.base = origin.base;
        this.files = move(files);
        const doc = new Document(move(json));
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

import type { ImplicitlyCopyable } from "@platform/core";
import { Document } from "./document";
import { Members } from "./members";
import { Attributes } from "./attributes";
import { forwards } from "./forwards";
import { assembly, TypeNames } from "./identity";
import { content } from "./digest";
import { image } from "./assets";

export class Assembly {
    readonly id: string;
    readonly path: string;
    readonly framework: boolean;
    readonly project: boolean;
    readonly raw: boolean;
    readonly memorySafetyV2: boolean;
    readonly content: string;
    readonly doc: Document;
    readonly members: Members;
    readonly attrs: Attributes;
    readonly aliases: Map<string, string>;
    constructor(path: string, trusted: boolean, project: boolean, raw: boolean, data: owned<uint8[]>) {
        this.path = path;
        this.framework = trusted;
        this.project = project;
        this.raw = raw;
        this.content = content(data);
        let doc = new Document(move(data));
        this.id = assembly(doc, 0);
        let members = new Members(doc);
        const attrs = new Attributes(doc, members);
        this.memorySafetyV2 = attrs.memorySafetyV2(doc);
        this.attrs = move(attrs);
        this.aliases = forwards(doc);
        this.members = move(members);
        this.doc = move(doc);
    }
}

export class Stamp implements ImplicitlyCopyable {
    readonly identity: string;
    readonly digest: string;
    constructor(identity: string, digest: string) {
        this.identity = identity;
        this.digest = digest;
    }
}

export class Assemblies {
    rows: Assembly[];
    spellings: TypeNames;
    remaining: uint32;
    work: uint32;
    constructor(bytes: uint32, work: uint32) {
        this.rows = [];
        this.spellings = new TypeNames();
        this.remaining = bytes;
        this.work = work;
    }
    // Runtime images share the byte limit but never supply declarations.
    runtime(this: mut<Assemblies>, path: string): Stamp {
        try {
            let data = image(path, this.remaining);
            this.remaining -= data.len();
            const digest = content(data);
            const doc = new Document(move(data));
            return new Stamp(assembly(doc, 0), digest);
        } catch (error) {
            throw new Error(path + ": " + error.message);
        }
    }

    add(this: mut<Assemblies>, path: string, trusted: boolean): Stamp {
        try {
            return this.register(path, trusted, false, false, image(path, this.remaining));
        } catch (error) {
            throw new Error(path + ": " + error.message);
        }
    }

    source(this: mut<Assemblies>, project: string, raw: boolean, data: owned<uint8[]>): void {
        this.register(project, false, true, raw, move(data));
    }

    private register(
        this: mut<Assemblies>,
        path: string,
        trusted: boolean,
        project: boolean,
        raw: boolean,
        data: owned<uint8[]>,
    ): Stamp {
        if (data.len() > this.remaining) {
            throw new Error("Assembly image exceeds byte limit");
        }
        this.remaining -= data.len();
        let row = new Assembly(path, trusted, project, raw, move(data));
        for (const other of this.rows) {
            if (row.id !== other.id) {
                continue;
            }
            if (row.content !== other.content || project !== other.project || raw !== other.raw) {
                throw new Error("Conflicts with " + other.path);
            }
            return new Stamp(other.id, other.content);
        }
        if (row.doc.count(2) > this.work) {
            throw new Error("Type index exceeds work limit");
        }
        this.work -= row.doc.count(2);
        for (const name of row.members.paths) {
            this.spellings.add(name);
        }
        const stamp = new Stamp(row.id, row.content);
        this.rows.push(move(row));
        return stamp;
    }
}

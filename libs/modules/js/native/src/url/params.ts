import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { Parameters } from "common:url/params";
import { UrlRecord } from "common:url/record";
import { parseForm } from "common:url/query";
import { setSearch } from "common:url/setters";

export function sharedList(entries: owned<Parameters>): Rc<Mutex<Parameters>> {
    return new Rc<Mutex<Parameters>>(new Mutex<Parameters>(move(entries)));
}

export class Document {
    record: UrlRecord;
    readonly parameters: Rc<Mutex<Parameters>>;
    private readonly changed: Rc<Atomic<boolean>>;

    constructor(record: owned<UrlRecord>) {
        const flag = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
        const entries = new Parameters(parseForm(record.query ?? ""), flag);
        this.changed = move(flag);
        this.parameters = sharedList(move(entries));
        this.record = move(record);
    }

    query(): string | null {
        if (!this.changed.value.load()) {
            return this.record.query;
        }
        let guard = this.parameters.value.lock();
        return guard.value.size() === 0 ? null : guard.value.toString();
    }

    private install(query: string | null): void {
        const entries = parseForm(query ?? "");
        let guard = this.parameters.value.lock();
        guard.value.list = move(entries);
        this.changed.value.store(false);
    }

    href(this: mut<Document>, record: owned<UrlRecord>): void {
        this.install(record.query);
        this.record = move(record);
    }

    search(this: mut<Document>, value: string): void {
        let next = new UrlRecord(this.record.scheme);
        setSearch(next, value);
        this.install(next.query);
        this.record.query = next.query;
    }
}

export function document(record: owned<UrlRecord>): Rc<Mutex<Document>> {
    return new Rc<Mutex<Document>>(new Mutex<Document>(new Document(move(record))));
}

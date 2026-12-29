import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { isEmpty, startsWith } from "common:text";
import { Clone } from "lang:capabilities";

import { parseUrl, required, relative, origin } from "common:url/parser";
import { Parameters, standalone } from "common:url/params";
import { UrlRecord, hostText, pathText, serialize } from "common:url/record";
import type { Address } from "common:url/endpoint";
import { setHash, setHost, setPassword, setPathname, setPort, setProtocol, setUsername } from "common:url/setters";

import { Document, document, sharedList } from "./url/params";
import { URLSearchParamsEntry } from "common:url/query";
export { URLSearchParamsEntry } from "common:url/query";

export class URLSearchParams implements Clone {
    private readonly state: Rc<Mutex<Parameters>>;

    constructor() {
        this.state = sharedList(new Parameters([], null));
    }
    constructor(init: string | null) {
        this.state = sharedList(new Parameters(standalone(init ?? ""), null));
    }
    constructor(init: Slice<URLSearchParamsEntry>) {
        this.state = sharedList(new Parameters([...init], null));
    }
    constructor(state: owned<Rc<Mutex<Parameters>>>) {
        this.state = move(state);
    }

    append(name: string, value: string): void {
        let guard = this.state.value.lock();
        guard.value.append(name, value);
    }

    delete(name: string): void {
        let guard = this.state.value.lock();
        guard.value.remove(name, null);
    }

    delete(name: string, value: string): void {
        let guard = this.state.value.lock();
        guard.value.remove(name, value);
    }

    get(name: string): string | null {
        let guard = this.state.value.lock();
        return guard.value.get(name);
    }

    getAll(name: string): string[] {
        let guard = this.state.value.lock();
        return guard.value.getAll(name);
    }

    has(name: string): boolean {
        let guard = this.state.value.lock();
        return guard.value.has(name, null);
    }

    has(name: string, value: string): boolean {
        let guard = this.state.value.lock();
        return guard.value.has(name, value);
    }

    set(name: string, value: string): void {
        let guard = this.state.value.lock();
        guard.value.set(name, value);
    }

    sort(): void {
        let guard = this.state.value.lock();
        guard.value.sort();
    }

    size(): uint32 {
        let guard = this.state.value.lock();
        return guard.value.size();
    }

    keys(): string[] {
        let guard = this.state.value.lock();
        return guard.value.keys();
    }

    values(): string[] {
        let guard = this.state.value.lock();
        return guard.value.values();
    }

    toString(): string {
        let guard = this.state.value.lock();
        return guard.value.toString();
    }

    forEach(callback: (entry: URLSearchParamsEntry) => void): void {
        const items = this.entries();
        for (const entry of items) {
            callback(entry);
        }
    }

    entries(): URLSearchParamsEntry[] {
        let result: URLSearchParamsEntry[] = [];
        let guard = this.state.value.lock();
        result.reserve(guard.value.size());
        for (const entry of guard.value.list) {
            result.push(new URLSearchParamsEntry(entry.name, entry.value));
        }
        return move(result);
    }
}

export class URL implements Address, Clone {
    private readonly state: Rc<Mutex<Document>>;

    constructor(input: string) {
        this.state = document(required(input, null));
    }

    constructor(input: string, base: string | null) {
        if (base === null) {
            this.state = document(required(input, null));
        } else {
            this.state = document(required(input, required(base, null)));
        }
    }

    static canParse(input: string): boolean {
        return parseUrl(input, null) !== null;
    }

    static canParse(input: string, base: string): boolean {
        return relative(input, base);
    }

    static parse(input: string): URL | null {
        try {
            return new URL(input);
        } catch (error) {
            if (error.message.startsWith("ERR_INVALID_URL:")) {
                return null;
            }
            throw move(error);
        }
    }

    static parse(input: string, base: string): URL | null {
        try {
            return new URL(input, base);
        } catch (error) {
            if (error.message.startsWith("ERR_INVALID_URL:")) {
                return null;
            }
            throw move(error);
        }
    }

    href(): string {
        let guard = this.state.value.lock();
        return serialize(guard.value.record, guard.value.query());
    }

    setHref(value: string): void {
        const record = required(value, null);
        let guard = this.state.value.lock();
        guard.value.href(move(record));
    }

    searchParams(): URLSearchParams {
        let guard = this.state.value.lock();
        return new URLSearchParams(guard.value.parameters.clone());
    }

    origin(): string {
        let guard = this.state.value.lock();
        return origin(guard.value.record);
    }

    protocol(): string {
        let guard = this.state.value.lock();
        return guard.value.record.scheme + ":";
    }

    username(): string {
        let guard = this.state.value.lock();
        return guard.value.record.username;
    }

    password(): string {
        let guard = this.state.value.lock();
        return guard.value.record.password;
    }

    hostname(): string {
        let guard = this.state.value.lock();
        return guard.value.record.host ?? "";
    }

    host(): string {
        let guard = this.state.value.lock();
        return hostText(guard.value.record);
    }

    pathname(): string {
        let guard = this.state.value.lock();
        return pathText(guard.value.record);
    }

    port(): string {
        let guard = this.state.value.lock();
        const value = guard.value.record.port;
        return value === null ? "" : `${value}`;
    }

    search(): string {
        let guard = this.state.value.lock();
        const query = guard.value.query() ?? "";
        return query.isEmpty() ? "" : "?" + query;
    }

    hash(): string {
        let guard = this.state.value.lock();
        const fragment = guard.value.record.fragment ?? "";
        return fragment.isEmpty() ? "" : "#" + fragment;
    }

    setSearch(value: string): void {
        let guard = this.state.value.lock();
        guard.value.search(value);
    }

    setProtocol(value: string): void {
        let guard = this.state.value.lock();
        setProtocol(guard.value.record, value);
    }

    setUsername(value: string): void {
        let guard = this.state.value.lock();
        setUsername(guard.value.record, value);
    }

    setPassword(value: string): void {
        let guard = this.state.value.lock();
        setPassword(guard.value.record, value);
    }

    setHost(value: string): void {
        let guard = this.state.value.lock();
        setHost(guard.value.record, value, false);
    }

    setHostname(value: string): void {
        let guard = this.state.value.lock();
        setHost(guard.value.record, value, true);
    }

    setPort(value: string): void {
        let guard = this.state.value.lock();
        setPort(guard.value.record, value);
    }

    setPathname(value: string): void {
        let guard = this.state.value.lock();
        setPathname(guard.value.record, value);
    }

    setHash(value: string): void {
        let guard = this.state.value.lock();
        setHash(guard.value.record, value);
    }
}

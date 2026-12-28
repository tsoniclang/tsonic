import { Copyable } from "lang:capabilities";
import type { URLSearchParams } from "../url";

export class QueryEntry implements Copyable {
    readonly name: string;
    readonly value: string;

    constructor(name: string, value: string) {
        this.name = name;
        this.value = value;
    }
}

export class LegacyUrl {
    readonly protocol: string | null;
    readonly slashes: boolean | null;
    readonly auth: string | null;
    readonly host: string | null;
    readonly port: string | null;
    readonly hostname: string | null;
    readonly hash: string | null;
    readonly search: string | null;
    readonly query: URLSearchParams | null;
    readonly pathname: string | null;
    readonly path: string | null;
    readonly href: string | null;

    constructor(
        protocol: string | null,
        slashes: boolean | null,
        auth: string | null,
        host: string | null,
        port: string | null,
        hostname: string | null,
        hash: string | null,
        search: string | null,
        query: URLSearchParams | null,
        pathname: string | null,
        path: string | null,
        href: string | null
    ) {
        this.protocol = protocol;
        this.slashes = slashes;
        this.auth = auth;
        this.host = host;
        this.port = port;
        this.hostname = hostname;
        this.hash = hash;
        this.search = search;
        this.query = copy(query);
        this.pathname = pathname;
        this.path = path;
        this.href = href;
    }
}

export class HttpUrlOptions {
    readonly protocol: string;
    readonly hostname: string;
    readonly port: string;
    readonly path: string;
    readonly auth: string | null;

    constructor(
        protocol: string,
        hostname: string,
        port: string,
        path: string,
        auth: string | null
    ) {
        this.protocol = protocol;
        this.hostname = hostname;
        this.port = port;
        this.path = path;
        this.auth = auth;
    }
}

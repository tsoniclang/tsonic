import { URL as NodeURL, URLSearchParams as NodeURLSearchParams } from "url";
import { QueryEntry } from "./parts";

export type QueryRecord = {
    name: string,
    value: string
};

export type LegacyParseRecord = {
    protocol: string | null,
    slashes: boolean | null,
    auth: string | null,
    host: string | null,
    port: string | null,
    hostname: string | null,
    hash: string | null,
    search: string | null,
    query: QueryRecord[],
    pathname: string | null,
    path: string | null,
    href: string | null
};

export type URLHandle = { value: NodeURL };
export type URLSearchParamsHandle = { value: NodeURLSearchParams };

export function makeNodeSearchParams(init: string | null): NodeURLSearchParams {
    if (init === null) {
        return new NodeURLSearchParams();
    }
    return new NodeURLSearchParams(init);
}

export function invalidUrlError(error: Error): Error {
    return new Error("ERR_INVALID_URL: " + error.message);
}

export function makeNodeURL(input: string, base: string | null): NodeURL {
    try {
        if (base === null) {
            return new NodeURL(input);
        }
        return new NodeURL(input, base);
    } catch (error) {
        throw invalidUrlError(error);
    }
}

export function searchParamsFromRecords(records: QueryRecord[]): URLSearchParamsHandle {
    const nativeParams = new NodeURLSearchParams();
    for (const record of records) {
        nativeParams.append(record.name, record.value);
    }
    return { value: move(nativeParams) };
}

export function toQueryEntries(records: QueryRecord[]): QueryEntry[] {
    let result: QueryEntry[] = [];
    for (const record of records) {
        const entry = new QueryEntry(record.name, record.value);
        result.add(move(entry));
    }
    return move(result);
}

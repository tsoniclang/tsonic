import { coded } from "../events/transport.mjs";
import { fileURLToPath as nodeFileURLToPath, format as nodeFormat, parse as nodeParse } from "url";

function queryRecords(query) {
    const records = [];
    for (const name of Object.keys(query)) {
        const value = query[name];
        if (Array.isArray(value)) {
            for (const item of value) {
                records.push({ name: name, value: item });
            }
        } else {
            records.push({ name: name, value: value });
        }
    }
    return records;
}

export function decodeAuthComponentNative(text) {
    return decodeURIComponent(text);
}

export function fileURLToPathNative(text) {
    try {
        return nodeFileURLToPath(text);
    } catch (error) {
        throw coded(error);
    }
}

export function paramsEntriesNative(params) {
    const result = [];
    for (const [name, value] of params.entries()) {
        result.push({ name: name, value: value });
    }
    return result;
}

export function paramsToStringNative(params) {
    return params.toString();
}

export function parseLegacyNative(input, parseQueryString) {
    const parsed = nodeParse(input, parseQueryString);
    const query = parseQueryString
        ? queryRecords(parsed.query) : [];
    return {
        protocol: parsed.protocol,
        slashes: parsed.slashes,
        auth: parsed.auth,
        host: parsed.host,
        port: parsed.port,
        hostname: parsed.hostname,
        hash: parsed.hash,
        search: parsed.search,
        query: query,
        pathname: parsed.pathname,
        path: parsed.path,
        href: parsed.href
    };
}

export function formatLegacyNative(record, entries) {
    const query = Object.create(null);
    for (const { name, value } of entries) {
        (query[name] ??= []).push(value);
    }
    return nodeFormat({ ...record, query });
}

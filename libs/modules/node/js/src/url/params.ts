export type QueryRecord = {
    name: string;
    value: string;
};

export type LegacyParseRecord = {
    protocol: string | null;
    slashes: boolean | null;
    auth: string | null;
    host: string | null;
    port: string | null;
    hostname: string | null;
    hash: string | null;
    search: string | null;
    query: QueryRecord[];
    pathname: string | null;
    path: string | null;
    href: string | null;
};

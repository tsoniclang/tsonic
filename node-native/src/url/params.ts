// Opaque aliases. Parameter entries occupy adjacent name and value positions.
export declare class URLSearchParamsHandle implements ImplicitlyCopyable {
    constructor(entries: owned<string[]>);
    count(): uint32;
    name(index: uint32): string;
    value(index: uint32): string;
    append(name: string, value: string): void;
    replace(entries: owned<string[]>, changed: boolean): void;
    changed(): boolean;
}

export declare class Authority {
    constructor(scheme: string, username: string, password: string, host: owned<string | null>, port: int32 | null);
}

export declare class Location {
    constructor(path: owned<string>, opaque: boolean, query: owned<string | null>,
        fragment: owned<string | null>, entries: owned<string[]>);
}

export declare class URLHandle implements ImplicitlyCopyable {
    constructor();
    scheme(): string;
    username(): string;
    password(): string;
    host(): string | null;
    port(): int32 | null;
    path(): string;
    opaque(): boolean;
    query(): string | null;
    fragment(): string | null;
    parameters(): URLSearchParamsHandle | null;
    attach(entries: owned<string[]>): URLSearchParamsHandle;
    replace(origin: owned<Authority>, location: owned<Location>): void;
    setAuthority(origin: owned<Authority>): void;
    setPath(path: owned<string>): void;
    setQuery(query: owned<string | null>, entries: owned<string[]>): void;
    setFragment(fragment: owned<string | null>): void;
}

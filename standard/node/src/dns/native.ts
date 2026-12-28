import { NativeSignal } from "../events/wake";

export declare class ResolverRef implements ImplicitlyCopyable {
    private constructor();
    getServers(): string[];
    cancel(): void;
}

export declare class Query implements ImplicitlyCopyable {
    private constructor();
}

export declare function createResolverNative(timeout: int32 | null, tries: uint32 | null): ResolverRef;
export declare function currentResolver(): ResolverRef;
export declare function defaultOrder(): string;
export declare function setOrder(order: string): void;
export declare function resolverSetLocalAddressNative(resolver: ResolverRef, ipv4: string, ipv6: string | null): void;
export declare function resolverSetServersNative(resolver: ResolverRef, servers: Slice<string>): void;

export declare function beginQuery(resolver: ResolverRef, name: string, kind: int32): Query;
export declare function complete(query: Query): boolean;
export declare function listenForCancel(query: Query, signal: NativeSignal): void;
export declare function interestCount(query: Query): uint32;
export declare function readiness(query: Query, index: uint32): Task<void>;
export declare function advance(query: Query, index: uint32): void;
export declare function checkAnswer(query: Query): void;

export declare function answerCount(query: Query): uint32;
export declare function answerKind(query: Query, index: uint32): uint32;
export declare function answerTtl(query: Query, index: uint32): uint32;
export declare function answerText(query: Query, index: uint32, key: uint32): string;
export declare function answerNumber(query: Query, index: uint32, key: uint32): uint32;
export declare function answerAddress(query: Query, index: uint32): string;
export declare function answerEntries(query: Query, index: uint32): string[];
export declare function answerBytes(query: Query, index: uint32): uint8[];

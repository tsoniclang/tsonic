export declare class NativeSession implements ImplicitlyCopyable {
    private constructor();
}

export declare class NativeEvent implements ImplicitlyCopyable {
    private constructor();
}

export declare function nativeSession(server: boolean, maximum: uint32, limit: uint32): NativeSession;
export declare function nativeSubmit(session: NativeSession, settings: Slice<uint32>): void;
export declare function nativeSettings(session: NativeSession, peer: boolean): uint32[];
export declare function nativeFeed(session: NativeSession, bytes: Slice<uint8>): void;
export declare function nativeOutput(session: NativeSession): uint8[];
export declare function nativeNext(session: NativeSession): NativeEvent | null;
export declare function eventKind(event: NativeEvent): uint32;
export declare function eventStream(event: NativeEvent): uint32;
export declare function eventCode(event: NativeEvent): uint32;
export declare function eventBytes(event: NativeEvent): uint8[];
export declare function eventFields(event: NativeEvent): string[];
export declare function nativeHeaders(session: NativeSession, stream: int32, fields: Slice<string>, ending: boolean, exclusive: boolean): uint32;
export declare function nativeData(session: NativeSession, stream: uint32, bytes: owned<uint8[]>, ending: boolean): void;
export declare function nativeConsume(session: NativeSession, stream: uint32, count: uint32): void;
export declare function nativeReset(session: NativeSession, stream: uint32, code: uint32): void;
export declare function nativePing(session: NativeSession, bytes: Slice<uint8>): void;
export declare function nativeGoaway(session: NativeSession): void;

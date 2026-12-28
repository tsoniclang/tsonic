export declare class NativeWebSocket {
    private constructor();
    private readonly identity: never;
}
export declare class NativeWebSocketListener {
    private constructor();
    private readonly identity: never;
}
export declare function nativeWebSocketCreate(url: string, protocols: string[]): NativeWebSocket;
export declare function nativeWebSocketUrl(socket: NativeWebSocket): string;
export declare function nativeWebSocketProtocol(socket: NativeWebSocket): string;
export declare function nativeWebSocketExtensions(socket: NativeWebSocket): string;
export declare function nativeWebSocketReadyState(socket: NativeWebSocket): number;
export declare function nativeWebSocketBufferedAmount(socket: NativeWebSocket): string;
export declare function nativeWebSocketSendText(socket: NativeWebSocket, text: string): void;
export declare function nativeWebSocketSendBytes(socket: NativeWebSocket, data: Uint8Array): void;
export declare function nativeWebSocketClose(socket: NativeWebSocket): void;
export declare function nativeWebSocketCloseWithCode(socket: NativeWebSocket, code: number, reason: string): void;
export declare function nativeWebSocketOnOpen(socket: NativeWebSocket, listener: () => void): NativeWebSocketListener;
export declare function nativeWebSocketOnMessage(socket: NativeWebSocket, listener: (isText: boolean, text: string, bytes: Uint8Array) => void): NativeWebSocketListener;
export declare function nativeWebSocketOnError(socket: NativeWebSocket, listener: (message: string) => void): NativeWebSocketListener;
export declare function nativeWebSocketOnClose(socket: NativeWebSocket, listener: (code: number, reason: string, wasClean: boolean) => void): NativeWebSocketListener;
export declare function nativeWebSocketRemove(listener: NativeWebSocketListener): void;

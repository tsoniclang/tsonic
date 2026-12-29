export declare class NativeStream {
    readonly readableEnded: boolean;
    private constructor();
    private readonly identity: never;
}
export declare class NativePort {
    constructor(stream: NativeStream, owns: boolean);
    readonly stream: NativeStream;
    private readonly identity: never;
}
export declare function hostTake(port: NativePort): Uint8Array | null;
export declare function hostWait(port: NativePort): Promise<void>;
export declare function hostDetach(port: NativePort): void;
export declare function hostPause(port: NativePort, paused: boolean): void;
export declare function hostWrite(port: NativePort, data: Uint8Array): Promise<void>;
export declare function hostEnd(port: NativePort): Promise<void>;
export declare function hostClose(port: NativePort): void;

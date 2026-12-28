export declare class NativeStream implements ImplicitlyCopyable {
}

export declare class NativePort implements ImplicitlyCopyable {
}

export declare function hostAdopt(native: NativeStream, owns: boolean): NativePort;
export declare function hostTake(port: NativePort): uint8[] | null;
export declare function hostEnded(port: NativePort): boolean;
export declare function hostWait(port: NativePort): Task<void>;
export declare function hostDetach(port: NativePort): void;
export declare function hostPause(port: NativePort, paused: boolean): void;
export declare function hostWrite(port: NativePort, data: owned<uint8[]>): Task<void>;
export declare function hostEnd(port: NativePort): Task<void>;
export declare function hostClose(port: NativePort): void;

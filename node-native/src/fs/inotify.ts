export declare class NativeWatch implements ImplicitlyCopyable {
    private constructor();
}

export declare function watchOpen(path: string, basename: string, recursive: boolean): NativeWatch;
export declare function watchNext(source: NativeWatch): string | null;
export declare function watchName(source: NativeWatch): string;
export declare function watchReady(source: NativeWatch): Task<void>;
export declare function watchClose(source: NativeWatch): void;
export declare function watchClosed(source: NativeWatch): boolean;

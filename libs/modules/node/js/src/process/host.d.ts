export declare function readEnvironment(name: string): string | null;
export declare function environmentNames(): string[];
export declare function setEnvironment(name: string, value: string): void;
export declare function removeEnvironment(name: string): void;
export declare function onExitNative(listener: (code: number) => void): () => void;
export declare function onBeforeExitNative(listener: (code: number) => void): () => void;
export declare function onUncaughtNative(listener: (message: string, code: string) => void): () => void;
export declare function onUnhandledNative(listener: (message: string) => void): () => void;
export declare function onSignalNative(signal: string, listener: () => void): () => void;
export declare function emitWarningNative(
    warning: string,
    isError: boolean,
    type: string | null,
    code: string | null,
    detail: string | null,
): void;
export declare function onWarningNative(
    listener: (warning: Error, type: string, code: string | null, detail: string | null) => void,
): () => void;

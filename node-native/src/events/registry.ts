export declare class Owner implements ImplicitlyCopyable {
    private constructor();
}

export declare class Ticket implements ImplicitlyCopyable {
    private constructor();
}

type Notice = (message: string, name: string, code: string | null, detail: string | null) => void;

export declare function stdinIsRaw(): boolean;
export declare function setStdinRawMode(enabled: boolean): void;
export declare function endProgram(code: int32): never;
export declare function eventOwner(): Owner;
export declare function endingListener(before: boolean, listener: owned<(code: int32) => void>): Ticket;
export declare function failureListener(task: boolean, listener: owned<Notice>): Ticket;
export declare function warningListener(listener: owned<Notice>): Ticket;
export declare function streamListener(fd: int32, drain: boolean, listener: owned<Notice>): Ticket;
export declare function prepareSignal(number: int32): boolean;
export declare function signalListener(number: int32 | null, listener: owned<(number: int32) => void>): Ticket;
export declare function nextSignal(ticket: Ticket): int32;
export declare function waitSignal(ticket: Ticket): Task<void>;
export declare function dispatchSignal(ticket: Ticket, number: int32): void;
export declare function reportStream(fd: int32, drain: boolean, message: string): void;
declare function detach(ticket: Ticket): void;

export function removal(ticket: owned<Ticket>): () => void {
    return move((): void => { detach(ticket); });
}

export declare function privateKey(): int64;
export declare function privateListener(key: int64, listener: owned<(code: int32) => void>): Ticket;
export declare function dispatchPrivate(key: int64, code: int32): void;
export declare function endPrivate(key: int64): void;

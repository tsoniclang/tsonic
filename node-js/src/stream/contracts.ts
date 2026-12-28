export interface ReadableSource {
    read(): Task<uint8[] | null>;
    close(): void;
}

export interface WritableSink {
    write(data: owned<uint8[]>): Task<void>;
    end(): Task<void>;
    close(): void;
}

export interface StreamCompletion {
    finished(): Task<void>;
}

export interface StreamStage {
    read(): Task<uint8[] | null>;
    write(data: owned<uint8[]>): Task<void>;
    end(): Task<void>;
    close(): void;
}

export class Server {
    private constructor();
    closeAllConnections(): void;
    closeIdleConnections(): void;
}
export class OutgoingMessage {
    protected constructor();
    flushHeaders(): void;
}
export class IncomingMessage {
    private constructor();
    setTimeout(milliseconds: number): this;
}
export class ClientRequest extends OutgoingMessage {
    private constructor();
    setNoDelay(noDelay: boolean): void;
    setSocketKeepAlive(enable: boolean, initialDelay: number): void;
    setTimeout(milliseconds: number): this;
}
export class ServerResponse extends OutgoingMessage {
    private constructor();
    writeContinue(): void;
    setTimeout(milliseconds: number): this;
}

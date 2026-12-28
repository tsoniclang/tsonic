export class Socket {
    private constructor();
    setSendBufferSize(size: number): void;
    setRecvBufferSize(size: number): void;
    getSendBufferSize(): number;
    getRecvBufferSize(): number;
    getSendQueueSize(): number;
    getSendQueueCount(): number;
    ref(): this;
    unref(): this;
}

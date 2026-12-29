export function getDefaultAutoSelectFamily(): boolean;
export function getDefaultAutoSelectFamilyAttemptTimeout(): number;
export function setDefaultAutoSelectFamily(value: boolean): void;
export function setDefaultAutoSelectFamilyAttemptTimeout(value: number): void;
export class Server {
    maxConnections?: number;
    protected constructor();
    listen(port: number, host?: string): this;
}
export class Socket {
    readonly destroyed: boolean;
    readonly bytesRead: number;
    readonly bytesWritten: number;
    destroy(): this;
    protected constructor();
    ref(): this;
    unref(): this;
    setNoDelay(noDelay: boolean): this;
    setKeepAlive(enable: boolean, initialDelay: number): this;
    setTimeout(milliseconds: number): this;
}

export interface PathOptions {
    path: string;
}
export function connect(options: PathOptions): Socket;

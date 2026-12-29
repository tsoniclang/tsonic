import { byteCount, toBytes } from "common:text";
import { Destination } from "./websocket/transport";
import { Socket } from "./websocket/socket";
import { WebSocketMessage, WebSocketCloseEvent } from "./websocket/events";
import { EventSubscription } from "./subscriptions/handle";

export { WebSocketMessage, WebSocketCloseEvent } from "./websocket/events";

export class WebSocket {
    static readonly CONNECTING: uint8 = 0;
    static readonly OPEN: uint8 = 1;
    static readonly CLOSING: uint8 = 2;
    static readonly CLOSED: uint8 = 3;
    readonly url: string;
    private readonly socket: Socket;

    constructor(url: string) {
        const site = new Destination(url, []);
        this.url = site.href;
        const socket = new Socket();
        socket.begin(move(site));
        this.socket = move(socket);
    }

    constructor(url: string, protocols: Slice<string>) {
        const site = new Destination(url, protocols);
        this.url = site.href;
        const socket = new Socket();
        socket.begin(move(site));
        this.socket = move(socket);
    }

    protocol(): string {
        return this.socket.protocol();
    }
    extensions(): string {
        return "";
    }
    readyState(): uint8 {
        return this.socket.phase();
    }
    bufferedAmount(): int64 {
        return this.socket.buffered();
    }

    send(data: string): void {
        if (this.readyState() < WebSocket.CLOSING) {
            this.socket.send(1, data.toBytes());
        }
    }

    send(data: Slice<uint8>): void {
        this.socket.send(2, data);
    }

    close(): void {
        this.socket.close(1005, "");
    }

    close(code: int32, reason: string): void {
        const state = this.readyState();
        if (state === WebSocket.CLOSING || state === WebSocket.CLOSED) {
            return;
        }
        if (code !== 1000 && (code < 3000 || code > 4999)) {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid WebSocket close code");
        }
        if (reason.byteCount() > 123) {
            throw new Error("ERR_INVALID_ARG_VALUE: WebSocket close reason is too long");
        }
        this.socket.close(code, reason);
    }

    onOpen(listener: owned<() => void>): EventSubscription {
        return this.socket.opened.add(
            move((value: boolean): void => {
                listener();
            }),
        );
    }

    onMessage(listener: owned<(message: WebSocketMessage) => void>): EventSubscription {
        return this.socket.messages.add(move(listener));
    }

    onError(listener: owned<(error: Error) => void>): EventSubscription {
        return this.socket.errors.add(
            move((message: string): void => {
                listener(new Error(message));
            }),
        );
    }

    onClose(listener: owned<(event: WebSocketCloseEvent) => void>): EventSubscription {
        return this.socket.closes.add(move(listener));
    }
}

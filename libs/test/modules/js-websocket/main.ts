import { WebSocket, WebSocketCloseEvent, WebSocketMessage } from "js:websocket";

export function main(): void {
    const message = new WebSocketMessage("ok");
    const closed = new WebSocketCloseEvent(1000, "done", true);
    if (closed.code !== 1000 || !closed.wasClean) {
        throw new Error("close");
    }
    if (!is<string>(message.data)) {
        throw new Error("message");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkWebSocketFields(subject: WebSocket): void {
    observe(subject.url);
}

function checkWebSocketConstants(): void {
    observe(WebSocket.CONNECTING);
    observe(WebSocket.OPEN);
    observe(WebSocket.CLOSING);
    observe(WebSocket.CLOSED);
}

function checkWebSocketConstruction(url: string): void {
    new WebSocket(url);
}
function checkWebSocketProtocol(subject: WebSocket): void {
    subject.protocol();
}
function checkWebSocketExtensions(subject: WebSocket): void {
    subject.extensions();
}
function checkWebSocketReadyState(subject: WebSocket): void {
    subject.readyState();
}
function checkWebSocketBufferedAmount(subject: WebSocket): void {
    subject.bufferedAmount();
}
function checkWebSocketSend(subject: WebSocket, data: string): void {
    subject.send(data);
}
function checkWebSocketClose(subject: WebSocket): void {
    subject.close();
}

function checkWebSocketOnOpen(subject: WebSocket, listener: owned<() => void>): void {
    subject.onOpen(move(listener));
}

function checkWebSocketOnMessage(subject: WebSocket, listener: owned<(message: WebSocketMessage) => void>): void {
    subject.onMessage(move(listener));
}

function checkWebSocketOnError(subject: WebSocket, listener: owned<(error: Error) => void>): void {
    subject.onError(move(listener));
}

function checkWebSocketOnClose(subject: WebSocket, listener: owned<(event: WebSocketCloseEvent) => void>): void {
    subject.onClose(move(listener));
}

function checkWebSocketCloseEventFields(subject: WebSocketCloseEvent): void {
    observe(subject.code);
    observe(subject.reason);
    observe(subject.wasClean);
}

function checkWebSocketCloseEventConstruction(code: int32, reason: string, wasClean: boolean): void {
    new WebSocketCloseEvent(code, reason, wasClean);
}

function checkWebSocketMessageFields(subject: WebSocketMessage): void {
    observe(subject.data);
}
function checkWebSocketMessageConstruction(data: string): void {
    new WebSocketMessage(data);
}

import {
    AddressInfo,
    BlockList,
    ConnectOptions,
    Server,
    ServerOptions,
    Socket,
    SocketAddress,
    connect,
    connectPath,
    createServer,
    getDefaultAutoSelectFamily,
    getDefaultAutoSelectFamilyAttemptTimeout,
    isIP,
    isIPv4,
    isIPv6,
    setDefaultAutoSelectFamily,
    setDefaultAutoSelectFamilyAttemptTimeout,
} from "node:net";

export function main(): void {
    if (isIP("127.0.0.1") !== 4 || !isIPv4("127.0.0.1")) {
        throw new Error("v4");
    }
    if (!isIPv6("::1") || isIP("invalid") !== 0) {
        throw new Error("v6");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkAddressInfoFields(subject: AddressInfo): void {
    observe(subject.address);
    observe(subject.family);
    observe(subject.port);
}

function checkAddressInfoConstruction(address: string, family: string, port: uint32): void {
    new AddressInfo(address, family, port);
}

function checkBlockListConstruction(): void {
    new BlockList();
}
function checkBlockListAddAddress(subject: mut<BlockList>, address: string): void {
    subject.addAddress(address);
}

function checkBlockListAddSubnet(subject: mut<BlockList>, network: string, prefixLength: int32): void {
    subject.addSubnet(network, prefixLength);
}

function checkBlockListAddRange(subject: mut<BlockList>, start: string, end: string): void {
    subject.addRange(start, end);
}

function checkBlockListCheck(subject: BlockList, address: string): void {
    subject.check(address);
}
function checkBlockListRules(subject: BlockList): void {
    subject.rules();
}

function checkConnectOptionsFields(subject: ConnectOptions): void {
    observe(subject.host);
    observe(subject.port);
    observe(subject.localAddress);
    observe(subject.localPort);
    observe(subject.family);
    observe(subject.autoSelectFamily);
    observe(subject.autoSelectFamilyAttemptTimeout);
}

function checkConnectOptionsConstruction(host: string, port: uint32): void {
    new ConnectOptions(host, port);
}
function checkServerListen(subject: Server, port: uint32): void {
    subject.listen(port);
}
function checkServerListenPath(subject: Server, path: string): void {
    subject.listenPath(path);
}
function checkServerAddress(subject: Server): void {
    subject.address();
}
function checkServerClosed(subject: Server): void {
    subject.closed();
}
function checkServerClose(subject: Server): void {
    subject.close();
}
function checkServerGetConnections(subject: Server): void {
    subject.getConnections();
}
function checkServerMaxConnections(subject: Server): void {
    subject.maxConnections();
}
function checkServerSetMaxConnections(subject: Server, value: int32): void {
    subject.setMaxConnections(value);
}

function checkServerOnConnection(subject: Server, handler: owned<(socket: owned<Socket>) => Task<void>>): void {
    subject.onConnection(move(handler));
}

function checkServerOnListening(subject: Server, handler: owned<() => void>): void {
    subject.onListening(move(handler));
}

function checkServerOnError(subject: Server, handler: owned<(error: Error) => void>): void {
    subject.onError(move(handler));
}

function checkServerOnClose(subject: Server, handler: owned<() => void>): void {
    subject.onClose(move(handler));
}

function checkServerOptionsFields(subject: ServerOptions): void {
    observe(subject.allowHalfOpen);
    observe(subject.pauseOnConnect);
    observe(subject.keepAlive);
    observe(subject.keepAliveInitialDelay);
}

function checkServerOptionsConstruction(): void {
    new ServerOptions();
}
function checkSocketConnect(subject: Socket, options: ConnectOptions): void {
    subject.connect(options);
}
function checkSocketConnectPath(subject: Socket, path: string): void {
    subject.connectPath(path);
}
function checkSocketRead(subject: Socket): void {
    subject.read();
}
function checkSocketReadText(subject: Socket): void {
    subject.readText();
}
function checkSocketWrite(subject: Socket, data: string): void {
    subject.write(data);
}
function checkSocketEnd(subject: Socket): void {
    subject.end();
}
function checkSocketClose(subject: Socket): void {
    subject.close();
}
function checkSocketResetAndDestroy(subject: Socket): void {
    subject.resetAndDestroy();
}
function checkSocketPause(subject: Socket): void {
    subject.pause();
}
function checkSocketResume(subject: Socket): void {
    subject.resume();
}
function checkSocketSetNoDelay(subject: Socket, noDelay: boolean): void {
    subject.setNoDelay(noDelay);
}

function checkSocketSetKeepAlive(subject: Socket, enable: boolean, initialDelay: uint32): void {
    subject.setKeepAlive(enable, initialDelay);
}

function checkSocketSetTimeout(subject: Socket, milliseconds: uint32): void {
    subject.setTimeout(milliseconds);
}
function checkSocketIsConnected(subject: Socket): void {
    subject.isConnected();
}
function checkSocketIsDestroyed(subject: Socket): void {
    subject.isDestroyed();
}
function checkSocketRemoteAddress(subject: Socket): void {
    subject.remoteAddress();
}
function checkSocketLocalAddress(subject: Socket): void {
    subject.localAddress();
}
function checkSocketBytesRead(subject: Socket): void {
    subject.bytesRead();
}
function checkSocketBytesWritten(subject: Socket): void {
    subject.bytesWritten();
}
function checkSocketRef(subject: Socket): void {
    subject.ref();
}
function checkSocketUnref(subject: Socket): void {
    subject.unref();
}

function checkSocketOnConnect(subject: Socket, handler: owned<() => Task<void>>): void {
    subject.onConnect(move(handler));
}

function checkSocketOnTimeout(subject: Socket, handler: owned<() => Task<void>>): void {
    subject.onTimeout(move(handler));
}

function checkSocketOnDrain(subject: Socket, handler: owned<() => Task<void>>): void {
    subject.onDrain(move(handler));
}

function checkSocketOnError(subject: Socket, handler: owned<(error: Error) => void>): void {
    subject.onError(move(handler));
}

function checkSocketOnClose(subject: Socket, handler: owned<(hadError: boolean) => void>): void {
    subject.onClose(move(handler));
}

function checkSocketValues(subject: Socket): void {
    subject.values();
}
function checkSocketFinished(subject: Socket): void {
    subject.finished();
}

function checkSocketAddressFields(subject: SocketAddress): void {
    observe(subject.address);
    observe(subject.family);
    observe(subject.port);
    observe(subject.flowlabel);
}

function checkSocketAddressConstruction(): void {
    new SocketAddress();
}
function checkConnect(options: ConnectOptions): void {
    connect(options);
}
function checkConnectPath(path: string): void {
    connectPath(path);
}
function checkCreateServer(): void {
    createServer();
}
function checkGetDefaultAutoSelectFamily(): void {
    getDefaultAutoSelectFamily();
}
function checkGetDefaultAutoSelectFamilyAttemptTimeout(): void {
    getDefaultAutoSelectFamilyAttemptTimeout();
}
function checkIsIP(input: string): void {
    isIP(input);
}
function checkIsIPv4(input: string): void {
    isIPv4(input);
}
function checkIsIPv6(input: string): void {
    isIPv6(input);
}
function checkSetDefaultAutoSelectFamily(value: boolean): void {
    setDefaultAutoSelectFamily(value);
}

function checkSetDefaultAutoSelectFamilyAttemptTimeout(milliseconds: uint32): void {
    setDefaultAutoSelectFamilyAttemptTimeout(milliseconds);
}

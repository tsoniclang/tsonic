import { startsWith } from "common:text";
import { createSocket } from "node:dgram";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const socket = createSocket("udp4");
    let rejected: uint32 = 0;
    const bind = socket.bind(65536);
    try { await move(bind); }
    catch (error) { if (error.message.startsWith("ERR_SOCKET_BAD_PORT:")) rejected += 1; else throw move(error); }
    const connect = socket.connect(65536, "127.0.0.1");
    try { await move(connect); }
    catch (error) { if (error.message.startsWith("ERR_SOCKET_BAD_PORT:")) rejected += 1; else throw move(error); }
    const bytes = socket.send([1], 65536);
    try { await move(bytes); }
    catch (error) { if (error.message.startsWith("ERR_SOCKET_BAD_PORT:")) rejected += 1; else throw move(error); }
    const text = socket.sendText("invalid", 65536, "127.0.0.1");
    try { await move(text); }
    catch (error) { if (error.message.startsWith("ERR_SOCKET_BAD_PORT:")) rejected += 1; else throw move(error); }
    if (rejected !== 4) throw new Error("expected validation at await");
    await socket.bind(0, "127.0.0.1");
    try { await socket.bind(0); } catch (error) { stdout().write("bound\n"); }
    try { await socket.sendText("no peer"); } catch (error) { stdout().write("peer\n"); }
    if (socket.getRecvBufferSize() === 0 || socket.getSendBufferSize() === 0) throw new Error("size");
    const token = socket.onClose((): void => { stdout().write("unsubscribed\n"); });
    token.close();
    const notify = socket.onClose((): void => { stdout().write("closed\n"); });
    await socket.close();
    if (!token.isClosed()) throw new Error("subscription");
    notify.close();
    try { await socket.close(); } catch (error) { stdout().write("twice\n"); }
    try { await socket.sendText("no", 1); } catch (error) { stdout().write("send\n"); }
}

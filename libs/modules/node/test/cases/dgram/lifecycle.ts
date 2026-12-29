import { startsWith } from "common:text";
import { createSocket } from "node:dgram";
import { stdout } from "node:process";

export async function main(): Task<void> {
    try { const invalid = createSocket("udp-invalid"); await invalid.close(); throw new Error("expected ERR_INVALID_ARG_VALUE:"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error); }

    const first = createSocket("udp4");
    const second = createSocket("udp4");

    if (first.getSendQueueCount() !== 0 || first.getSendQueueSize() !== 0) throw new Error("initial queue");
    const unconnectedPeer = first.remoteAddress();
    if (unconnectedPeer !== null) throw new Error("unconnected remoteAddress");

    try { first.disconnect(); throw new Error("expected ERR_SOCKET_DGRAM_NOT_CONNECTED:"); }
    catch (error) { if (!error.message.startsWith("ERR_SOCKET_DGRAM_NOT_CONNECTED:")) throw move(error); }

    await first.bind(0, "127.0.0.1");
    await second.bind(0, "127.0.0.1");

    try { first.setTTL(256); throw new Error("expected EINVAL:"); }
    catch (error) { if (!error.message.startsWith("EINVAL:")) throw move(error); }
    try { first.setMulticastTTL(256); throw new Error("expected EINVAL:"); }
    catch (error) { if (!error.message.startsWith("EINVAL:")) throw move(error); }

    first.setMulticastTTL(0);
    try { first.setTTL(0); throw new Error("expected EINVAL"); }
    catch (error) { if (!error.message.startsWith("EINVAL:")) throw move(error); }
    const failed = first.connect(0, "127.0.0.1");
    try { await move(failed); throw new Error("accepted zero"); }
    catch (error) { if (!error.message.startsWith("ERR_SOCKET_BAD_PORT:")) throw move(error); }
    const assignedPort = second.address().port;
    await first.connect(assignedPort, "127.0.0.1");
    const connectedPeer = first.remoteAddress();
    if (connectedPeer === null || connectedPeer.port !== assignedPort) throw new Error("connected remoteAddress");

    try { await first.connect(assignedPort, "127.0.0.1"); throw new Error("expected ERR_SOCKET_DGRAM_IS_CONNECTED:"); }
    catch (error) { if (!error.message.startsWith("ERR_SOCKET_DGRAM_IS_CONNECTED:")) throw move(error); }
    try { await first.sendText("busy", assignedPort, "127.0.0.1"); throw new Error("expected ERR_SOCKET_DGRAM_IS_CONNECTED:"); }
    catch (error) { if (!error.message.startsWith("ERR_SOCKET_DGRAM_IS_CONNECTED:")) throw move(error); }

    const pending = first.sendText("queued");
    const closing = first.close();
    if (await move(pending) !== 6) throw new Error("send before close");
    await move(closing);
    try { first.getSendQueueCount(); throw new Error("closed queue"); }
    catch (error) { if (!error.message.startsWith("ERR_SOCKET_DGRAM_NOT_RUNNING:")) throw move(error); }
    await second.close();

    try { await first.bind(0, "127.0.0.1"); throw new Error("expected ERR_SOCKET_DGRAM_NOT_RUNNING:"); }
    catch (error) { if (!error.message.startsWith("ERR_SOCKET_DGRAM_NOT_RUNNING:")) throw move(error); }
    try { await first.connect(assignedPort, "127.0.0.1"); throw new Error("expected ERR_SOCKET_DGRAM_NOT_RUNNING:"); }
    catch (error) { if (!error.message.startsWith("ERR_SOCKET_DGRAM_NOT_RUNNING:")) throw move(error); }

    stdout().write("udp-state ok\n");
}

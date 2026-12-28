import { startsWith } from "common:text";
import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { createSocket, Socket, RemoteInfo, SocketOptions } from "node:dgram";
import { setTimeout } from "node:timers/promises";
import { stdout } from "node:process";

async function waitFor(counter: owned<Rc<Atomic<uint32>>>, target: uint32): Task<void> {
    let attempts: uint32 = 0;
    while (counter.value.load() < target && attempts < 200) {
        await setTimeout(10);
        attempts += 1;
    }
    if (counter.value.load() < target) throw new Error("timeout");
}

function remoteInfo(): void {
    const remote = new RemoteInfo("127.0.0.1", "udp4", 41234, 7);
    if (remote.address !== "127.0.0.1" || remote.family !== "udp4" || remote.port !== 41234 || remote.size !== 7) throw new Error("remote");
}

async function membership(): Task<void> {
    const member = createSocket("udp4");
    try { member.address(); throw new Error("early address"); }
    catch (error) { if (!error.message.startsWith("EBADF:")) throw move(error); }
    try { member.setBroadcast(true); throw new Error("early broadcast"); }
    catch (error) { if (!error.message.startsWith("EBADF:")) throw move(error); }
    try { member.setMulticastLoopback(true); throw new Error("early loopback"); }
    catch (error) { if (!error.message.startsWith("EBADF:")) throw move(error); }
    try { member.setTTL(1); throw new Error("early ttl"); }
    catch (error) { if (!error.message.startsWith("EBADF:")) throw move(error); }
    try { member.setMulticastTTL(1); throw new Error("early multicast ttl"); }
    catch (error) { if (!error.message.startsWith("EBADF:")) throw move(error); }
    try { member.addMembership("bad address"); throw new Error("invalid membership"); }
    catch (error) { if (!error.message.startsWith("EINVAL:")) throw move(error); }
    try { member.dropMembership("bad address"); throw new Error("invalid removal"); }
    catch (error) { if (!error.message.startsWith("EINVAL:")) throw move(error); }
    member.addMembership("239.255.0.1", "127.0.0.1");
    const membershipPort = member.address().port;
    if (membershipPort === 0) throw new Error("no implicit port");
    member.dropMembership("239.255.0.1", "127.0.0.1");
    if (member.address().port !== membershipPort) throw new Error("implicit port changed");
    await member.close();
}

export async function main(): Task<void> {
    let options = new SocketOptions("udp6");
    options.family = "udp4";
    if (options.family !== "udp4") throw new Error("options family");
    if (options.reuseAddr !== null || options.ipv6Only !== null) throw new Error("options flags");
    if (options.recvBufferSize !== null || options.sendBufferSize !== null) throw new Error("options sizes");
    options.reuseAddr = true;
    options.ipv6Only = false;
    options.recvBufferSize = 65536;
    options.sendBufferSize = 65536;
    if ((options.reuseAddr ?? false) !== true) throw new Error("reuseAddr");
    if ((options.ipv6Only ?? true) !== false) throw new Error("ipv6Only");
    if ((options.recvBufferSize ?? 0) !== 65536 || (options.sendBufferSize ?? 0) !== 65536) throw new Error("option buffers");

    remoteInfo();

    const received = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const receivedDone = received.clone();
    const listener = move(async (data: owned<uint8[]>, info: owned<RemoteInfo>): Task<void> => {
        if (info.address !== "127.0.0.1" || info.family !== "IPv4" || info.port === 0 || info.size !== 2) throw new Error("info");
        if (data.len() !== 2 || data[0] !== 111 || data[1] !== 107) throw new Error("payload");
        receivedDone.value.store(receivedDone.value.load() + 1);
    });
    const receiver = createSocket(options, move(listener));
    const listening = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const listeningHit = listening.clone();
    const listenerToken = receiver.onListening(move((): void => {
        listeningHit.value.store(listeningHit.value.load() + 1);
    }));
    await receiver.bind(0, "127.0.0.1");
    await waitFor(listening.clone(), 1);
    if (listening.value.load() !== 1) throw new Error("listening");
    const receiverPort = receiver.address().port;

    const sender = createSocket(options);
    await membership();
    await sender.bind(0, "127.0.0.1");
    if (sender.address().port === 0) throw new Error("sender port");
    sender.setBroadcast(true);
    sender.setTTL(32);
    sender.setMulticastTTL(1);
    sender.setMulticastLoopback(false);
    sender.setRecvBufferSize(65536);
    sender.setSendBufferSize(65536);
    if (sender.getRecvBufferSize() === 0 || sender.getSendBufferSize() === 0) throw new Error("buffer readiness");
    if (sender.getSendQueueCount() !== 0 || sender.getSendQueueSize() !== 0) throw new Error("queue");
    sender.unref();
    sender.ref();

    const payload: uint8[] = [111, 107];
    const sent = await sender.send(move(payload), receiverPort, "127.0.0.1");
    if (sent !== 2) throw new Error("send");
    await waitFor(received.clone(), 1);

    await checkFailure(move(sender));
    await checkPeer(receiverPort);
    listenerToken.close();
    await receiver.close();
    stdout().write("net dgram-options ok\n");
}

async function checkFailure(sender: owned<Socket>): Task<void> {
    const probe = createSocket("udp4");
    const errors = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const errorHit = errors.clone();
    const errorToken = probe.onError(move((error: Error): void => {
        if (error.message !== "probe") throw new Error("error");
        errorHit.value.store(errorHit.value.load() + 1);
    }));
    const direct = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const directHit = direct.clone();
    const messageToken = probe.onMessage(move(async (data: owned<uint8[]>, info: owned<RemoteInfo>): Task<void> => {
        if (info.family !== "IPv4" || info.address !== "127.0.0.1" || info.size !== 1) throw new Error("probe info");
        if (data.len() !== 1 || data[0] !== 7) throw new Error("probe data");
        directHit.value.store(directHit.value.load() + 1);
        throw new Error("probe");
    }));
    await probe.bind(0, "127.0.0.1");
    const probePort = probe.address().port;
    const probePayload: uint8[] = [7];
    const probeSent = await sender.send(move(probePayload), probePort, "127.0.0.1");
    if (probeSent !== 1) throw new Error("probe send");
    await waitFor(direct.clone(), 1);
    await waitFor(errors.clone(), 1);
    if (direct.value.load() !== 1 || errors.value.load() !== 1) throw new Error("probe result");
    errorToken.close();
    messageToken.close();
    await probe.close();
    await sender.close();
}

async function checkPeer(receiverPort: uint32): Task<void> {

    const connector = createSocket("udp4");
    const connected = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const connectedHit = connected.clone();
    const connectToken = connector.onConnect(move((): void => {
        connectedHit.value.store(connectedHit.value.load() + 1);
    }));
    await connector.connect(receiverPort);
    await waitFor(connected.clone(), 1);
    const peer = connector.remoteAddress();
    if (peer === null || peer.address !== "127.0.0.1" || peer.family !== "IPv4" || peer.port !== receiverPort) throw new Error("peer");
    connectToken.close();
    connector.disconnect();
    await connector.close();
}

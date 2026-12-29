#nullable enable
using System.Diagnostics.CodeAnalysis;
using System.Net;
using System.Net.Sockets;

namespace Tsonic.Platform;

public static class SocketCalls
{
    public static EndPoint UnixAddress(string path) => new UnixDomainSocketEndPoint(path);
    public static EndPoint InternetAddress(IPAddress ip, int port) => new IPEndPoint(ip, port);
    public static void SetIPv4Membership(Socket socket, SocketOptionName option, MulticastOption value) =>
        socket.SetSocketOption(SocketOptionLevel.IP, option, value);
    public static void SetIPv6Membership(Socket socket, SocketOptionName option, IPv6MulticastOption value) =>
        socket.SetSocketOption(SocketOptionLevel.IPv6, option, value);
    [DoesNotReturn]
    public static void ThrowSocketError(int code) => throw new SocketException(code);
}

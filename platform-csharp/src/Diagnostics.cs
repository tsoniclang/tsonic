#nullable enable
using System;
using System.ComponentModel;
using System.Diagnostics.CodeAnalysis;
using System.IO;
using System.Net.Sockets;
using Tsonic.Native;

namespace Tsonic.Platform;

// The discriminator is an explicit interface number from the common
// host-failure table. No generated union, lookup table or error registry.
public sealed class Fault : Owner
{
    private readonly uint category;
    private readonly int? number;

    internal Fault(uint category, int? number)
    {
        this.category = category;
        this.number = number;
    }

    public uint kind() => category;
    public int? code() => number;
    public string? name() => null;
    public override void Dispose() { }
}

public static class Diagnostics
{
    public static string stack() => Environment.StackTrace;
    public static string message(Exception error) => error.Message;
    [DoesNotReturn]
    public static void damaged(string message) => Environment.FailFast(message);

    // The checked Error is a snapshot. Its cause, when present, is the
    // host exception. An ordinary language error carries no such cause.
    public static Fault? fault(Exception error)
    {
        if (error.InnerException is not { } cause) return null;
        while (cause.InnerException is { } next && cause is not Win32Exception)
            cause = next;

        if (cause is SocketException socket)
            return new Fault(SocketKind(socket.SocketErrorCode), socket.NativeErrorCode);
        if (cause is Win32Exception native)
            return new Fault(NativeKind(native.NativeErrorCode), native.NativeErrorCode);

        uint result = unchecked((uint)cause.HResult);
        if ((result >> 16) == 0x8007)
        {
            int number = (int)(result & 0xffff);
            return new Fault(WindowsKind(number), number);
        }
        if (cause is IOException && result is > 0 and <= int.MaxValue)
            return new Fault(NativeKind((int)result), (int)result);
        return new Fault(cause switch
        {
            FileNotFoundException or DirectoryNotFoundException => 1,
            UnauthorizedAccessException => 3,
            ArgumentException => 7,
            PathTooLongException => 12,
            OutOfMemoryException => 17,
            _ => 0
        }, null);
    }

    private static uint SocketKind(SocketError code) => code switch
    {
        SocketError.AccessDenied => 3,
        SocketError.InvalidArgument => 7,
        SocketError.TooManyOpenSockets => 14,
        SocketError.NoBufferSpaceAvailable => 16,
        SocketError.AddressFamilyNotSupported => 18,
        SocketError.AddressNotAvailable => 19,
        SocketError.ConnectionRefused => 20,
        SocketError.WouldBlock => 21,
        SocketError.Shutdown => 22,
        _ => 0
    };

    private static uint WindowsKind(int code) => code switch
    {
        2 or 3 => 1,
        267 => 2,
        5 => 3,
        80 or 183 => 4,
        145 => 6,
        87 or 123 => 7,
        19 => 8,
        17 => 9,
        32 or 33 or 170 => 11,
        206 => 12,
        39 or 112 => 13,
        4 => 14,
        8 or 14 => 17,
        109 or 232 => 22,
        _ => 0
    };

    private static uint NativeKind(int code)
    {
        if (OperatingSystem.IsWindows()) return WindowsKind(code);
        bool mac = OperatingSystem.IsMacOS();
        return code switch
        {
            2 => 1,
            20 => 2,
            1 or 13 => 3,
            17 => 4,
            21 => 5,
            22 => 7,
            30 => 8,
            18 => 9,
            16 => 11,
            28 => 13,
            24 => 14,
            23 => 15,
            12 => 17,
            32 => 22,
            _ when code == (mac ? 66 : 39) => 6,
            _ when code == (mac ? 62 : 40) => 10,
            _ when code == (mac ? 63 : 36) => 12,
            _ when code == (mac ? 55 : 105) => 16,
            _ when code == (mac ? 47 : 97) => 18,
            _ when code == (mac ? 49 : 99) => 19,
            _ when code == (mac ? 61 : 111) => 20,
            _ when code == (mac ? 35 : 11) => 21,
            _ => 0
        };
    }
}

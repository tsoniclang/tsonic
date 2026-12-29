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
    private readonly string? text;

    internal Fault(uint category, int? number, string? text = null)
    {
        this.category = category;
        this.number = number;
        this.text = text;
    }

    public uint kind() => category;
    public int? code() => number;
    public string? name() => text;
    public override void Dispose() { }
}

public static class Diagnostics
{
    public static string stack() => Environment.StackTrace;
    [DoesNotReturn]
    public static void damaged(string message) => Environment.FailFast(message);

    // The checked Error is a snapshot. Its cause, when present, is the
    // host exception. An ordinary language error carries no such cause.
    public static Fault? fault(Exception error)
    {
        if (error is IHostFailure { Kind: uint kind } report)
        {
            return new Fault(kind, report.Number, report.Code);
        }
        if (error.InnerException is not { } cause) return null;
        while (cause.InnerException is { } next && cause is not Win32Exception)
            cause = next;

        if (cause is SocketException socket)
            return new Fault(SocketKind(socket.SocketErrorCode), socket.NativeErrorCode);
        if (cause is Win32Exception native)
            return new Fault(NativeKind(native.NativeErrorCode), native.NativeErrorCode);

        // LLD §16.3. Facility HRESULTs on Unix have no errno payload.
        if (cause is IOException && cause.HResult > 0)
            return new Fault(NativeKind(cause.HResult), cause.HResult);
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

    private static uint NativeKind(int code)
    {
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
            31 => 10,
            16 or 26 => 11,
            28 => 13,
            24 => 14,
            23 => 15,
            12 => 17,
            32 => 22,
            _ when code == (mac ? 66 : 39) => 6,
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

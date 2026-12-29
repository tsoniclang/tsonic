use std::io::{self, ErrorKind, Write};
use tsonic_runtime::{Failure, Text, fault::NativeCode};

pub struct Fault {
    kind: u32,
    code: Option<i32>,
    name: Option<Text>,
}

impl Fault {
    pub fn kind(&self) -> u32 { self.kind }
    pub fn code(&self) -> Option<i32> { self.code }
    pub fn name(&self) -> Option<Text> { self.name.clone() }
}

// The numbers are the public arms in common/LLD-text-and-graphs.md.
fn kind(cause: &io::Error) -> u32 {
    match cause.raw_os_error() {
        Some(libc::EMLINK) => return 10,
        Some(libc::EBUSY) | Some(libc::ETXTBSY) => return 11,
        Some(libc::ENAMETOOLONG) => return 12,
        Some(libc::EMFILE) => return 14,
        Some(libc::ENFILE) => return 15,
        Some(libc::ENOBUFS) => return 16,
        Some(libc::EAFNOSUPPORT) => return 18,
        _ => {}
    }
    match cause.kind() {
        ErrorKind::NotFound => 1,
        ErrorKind::NotADirectory => 2,
        ErrorKind::PermissionDenied => 3,
        ErrorKind::AlreadyExists => 4,
        ErrorKind::IsADirectory => 5,
        ErrorKind::DirectoryNotEmpty => 6,
        ErrorKind::InvalidInput => 7,
        ErrorKind::ReadOnlyFilesystem => 8,
        ErrorKind::CrossesDevices => 9,
        ErrorKind::ResourceBusy => 11,
        ErrorKind::StorageFull => 13,
        ErrorKind::OutOfMemory => 17,
        ErrorKind::AddrNotAvailable => 19,
        ErrorKind::ConnectionRefused => 20,
        ErrorKind::WouldBlock => 21,
        ErrorKind::BrokenPipe => 22,
        _ => 0,
    }
}

pub fn fault(error: &Failure) -> Option<Fault> {
    if let Some((kind, detail)) = error.host_cause() {
        let (code, name) = match detail {
            NativeCode::Absent => (None, None),
            NativeCode::Number(n) => (Some(*n), None),
            NativeCode::Name(s) => (None, Some(s.clone())),
        };
        return Some(Fault { kind, code, name });
    }
    let cause = error.io_cause()?;
    Some(Fault { kind: kind(cause), code: cause.raw_os_error(), name: None })
}

pub fn claim(error: &mut Failure) -> bool { !std::mem::replace(&mut error.offered, true) }

pub fn damaged(message: &str) -> ! {
    let _ = writeln!(io::stderr(), "{message}");
    std::process::abort()
}

pub fn stack() -> Text { Text::from(std::backtrace::Backtrace::force_capture().to_string()) }

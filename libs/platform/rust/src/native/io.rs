use std::fs::File;
use std::io::{self, ErrorKind, Read, Write};
use std::os::unix::fs::FileExt;
use std::os::fd::{AsRawFd, RawFd};
use std::sync::{Arc, Mutex};

enum Resource {
    Owned(File),
    Standard(RawFd),
}

#[derive(Clone)]
pub struct Endpoint(Arc<Mutex<Option<Arc<Resource>>>>);
pub struct Lease(Arc<Resource>);

impl Endpoint {
    fn new(resource: Resource) -> Self {
        Self(Arc::new(Mutex::new(Some(Arc::new(resource)))))
    }

    pub fn acquire(&self) -> io::Result<Lease> {
        let handle = self.0.lock().unwrap_or_else(|e| e.into_inner());
        handle.as_ref().cloned().map(Lease).ok_or_else(closed)
    }
}

impl PartialEq for Endpoint {
    fn eq(&self, other: &Self) -> bool { Arc::ptr_eq(&self.0, &other.0) }
}

fn closed() -> io::Error { io::Error::from_raw_os_error(libc::EBADF) }

impl Lease {
    pub fn descriptor(&self) -> RawFd {
        match self.0.as_ref() {
            Resource::Owned(file) => file.as_raw_fd(),
            Resource::Standard(fd) => *fd,
        }
    }
}

pub fn adopt(file: File) -> Endpoint { Endpoint::new(Resource::Owned(file)) }

pub fn standard(fd: RawFd) -> io::Result<Endpoint> {
    if !(0..=2).contains(&fd) { return Err(ErrorKind::InvalidInput.into()); }
    Ok(Endpoint::new(Resource::Standard(fd)))
}

pub fn file(lease: &Lease) -> io::Result<&File> {
    match lease.0.as_ref() {
        Resource::Owned(file) => Ok(file),
        Resource::Standard(_) => Err(ErrorKind::InvalidInput.into()),
    }
}

fn offset(position: i64) -> io::Result<u64> {
    u64::try_from(position).map_err(|_| io::Error::from_raw_os_error(libc::EINVAL))
}

// The checked slice length fits u32. A transfer can consume only a prefix.
fn read_file(mut source: &File, bytes: &mut [u8], position: Option<i64>) -> io::Result<u32> {
    if bytes.is_empty() { return Ok(0); }
    let used = match position {
        Some(pos) => source.read_at(bytes, offset(pos)?)?,
        None => source.read(bytes)?,
    };
    Ok(tsonic_runtime::list::count(used))
}

fn write_file(mut target: &File, bytes: &[u8], position: Option<i64>) -> io::Result<u32> {
    let used = match position {
        Some(pos) => target.write_at(bytes, offset(pos)?)?,
        None => target.write(bytes)?,
    };
    Ok(tsonic_runtime::list::count(used))
}

fn transferred(used: libc::ssize_t) -> io::Result<u32> {
    if used < 0 { return Err(io::Error::last_os_error()); }
    u32::try_from(used).map_err(|_| io::Error::from_raw_os_error(libc::EOVERFLOW))
}

fn checked_count(len: usize) -> io::Result<usize> {
    if len > u32::MAX as usize || len > isize::MAX as usize {
        return Err(io::Error::from_raw_os_error(libc::EOVERFLOW));
    }
    Ok(len)
}

// These numbers are borrowed from a foreign owner. The kernel verifies the
// descriptor. A duplicate could release record locks when the duplicate closes.
fn read_borrowed(fd: RawFd, bytes: &mut [u8], position: Option<i64>) -> io::Result<u32> {
    if bytes.is_empty() { return Ok(0); }
    let count = checked_count(bytes.len())?;
    let data = bytes.as_mut_ptr().cast();
    transferred(match position {
        // SAFETY: the mutable slice grants exclusive access to count initialized bytes for this call.
        Some(at) => unsafe { libc::pread(fd, data, count, at) },
        // SAFETY: the same exclusive range remains live until read returns.
        None => unsafe { libc::read(fd, data, count) },
    })
}

fn write_borrowed(fd: RawFd, bytes: &[u8], position: Option<i64>) -> io::Result<u32> {
    let count = checked_count(bytes.len())?;
    let data = bytes.as_ptr().cast();
    transferred(match position {
        // SAFETY: data points at the immutable initialized slice for exactly count bytes.
        Some(at) => unsafe { libc::pwrite(fd, data, count, at) },
        // SAFETY: the same read loan outlives write, including an empty call.
        None => unsafe { libc::write(fd, data, count) },
    })
}

fn retry(outcome: io::Result<u32>) -> io::Result<Option<u32>> {
    match outcome {
        Err(error) if error.kind() == ErrorKind::WouldBlock => Ok(None),
        other => other.map(Some),
    }
}

pub fn receive(fd: RawFd, bytes: &mut [u8], position: Option<i64>) -> io::Result<Option<u32>> {
    retry(read_borrowed(fd, bytes, position))
}

pub fn send(fd: RawFd, bytes: &[u8], position: Option<i64>) -> io::Result<Option<u32>> {
    if bytes.is_empty() { return Ok(Some(0)); }
    retry(write_borrowed(fd, bytes, position))
}

pub fn read(lease: &Lease, data: &mut [u8], position: Option<i64>) -> io::Result<u32> {
    match lease.0.as_ref() {
        Resource::Owned(source) => read_file(source, data, position),
        Resource::Standard(fd) => read_borrowed(*fd, data, position),
    }
}

pub fn write(lease: &Lease, data: &[u8], position: Option<i64>) -> io::Result<u32> {
    match lease.0.as_ref() {
        Resource::Owned(target) => write_file(target, data, position),
        Resource::Standard(fd) => write_borrowed(*fd, data, position),
    }
}

pub fn close(port: &Endpoint) -> io::Result<()> {
    let owner = port.0.lock().unwrap_or_else(|e| e.into_inner()).take();
    drop(owner.ok_or_else(closed)?);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn borrowed_numbers_preserve_failure_kind_and_do_not_close() {
        let mut bytes = [17; 1];
        assert_eq!(receive(-1, &mut bytes, None).unwrap_err().raw_os_error(), Some(libc::EBADF));
        assert_eq!(bytes, [17]);
        assert_eq!(send(-1, &[], None).unwrap(), Some(0));
        let (reader, writer) = std::io::pipe().unwrap();
        for value in [19, 31] {
            assert_eq!(send(writer.as_raw_fd(), &[value], None).unwrap(), Some(1));
            assert_eq!(receive(reader.as_raw_fd(), &mut bytes, None).unwrap(), Some(1));
            assert_eq!(bytes, [value]);
        }
        assert_eq!(retry(Err(io::ErrorKind::WouldBlock.into())).unwrap(), None);
        assert!(retry(Err(io::ErrorKind::Interrupted.into())).is_err());
    }

    #[test]
    fn active_lease_keeps_the_file_and_its_cursor() {
        let port = adopt(File::open(concat!(env!("CARGO_MANIFEST_DIR"), "/Cargo.toml")).unwrap());
        let lease = port.acquire().unwrap();
        close(&port).unwrap();

        let mut bytes = [17; 5];
        assert_eq!(read(&lease, &mut bytes[1..4], Some(1)).unwrap(), 3);
        assert_eq!(&bytes, b"\x11pac\x11");
        assert_eq!(read(&lease, &mut bytes[..1], None).unwrap(), 1);
        assert_eq!(bytes[0], b'[');
        assert_eq!(read(&lease, &mut bytes, Some(-1)).unwrap_err().raw_os_error(), Some(libc::EINVAL));
        assert_eq!(read(&lease, &mut bytes, Some(1_000_000)).unwrap(), 0);
    }

    #[test]
    fn pipe_keeps_short_counts_tail_and_eof() {
        let (reader, writer) = std::io::pipe().unwrap();
        let reader = File::from(std::os::fd::OwnedFd::from(reader));
        let writer = File::from(std::os::fd::OwnedFd::from(writer));
        assert_eq!(write_file(&writer, b"abc", None).unwrap(), 3);
        drop(writer);
        let mut bytes = [17; 5];
        assert_eq!(read_file(&reader, &mut bytes, None).unwrap(), 3);
        assert_eq!(&bytes, b"abc\x11\x11");
        assert_eq!(read_file(&reader, &mut bytes, None).unwrap(), 0);
    }

    #[test]
    fn identity_is_the_shared_registration_even_after_close() {
        let first = standard(1).unwrap();
        let copy = first.clone();
        let second = standard(1).unwrap();
        assert!(first == copy);
        assert!(first != second);
        close(&first).unwrap();
        assert!(copy.acquire().is_err());
        assert!(second.acquire().is_ok());
        close(&second).unwrap();
        assert!(first == copy);
        assert!(first != second);
    }
}

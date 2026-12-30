use crate::io::Lease;
use std::io::{self, ErrorKind};
use std::os::fd::RawFd;
use std::time::{Duration, Instant};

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
pub(crate) fn read_borrowed(fd: RawFd, bytes: &mut [u8], position: Option<i64>) -> io::Result<u32> {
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

pub(crate) fn write_borrowed(fd: RawFd, bytes: &[u8], position: Option<i64>) -> io::Result<u32> {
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

fn remaining(timeout: i32, elapsed: Duration) -> i32 {
    if timeout <= 0 { return timeout; }
    let left = Duration::from_millis(timeout as u64).saturating_sub(elapsed);
    left.as_nanos().div_ceil(1_000_000) as i32
}

fn ready(
    descriptors: impl ExactSizeIterator<Item = RawFd>, writing: &[bool], timeout: i32,
) -> io::Result<Vec<u32>> {
    let length = descriptors.len();
    if length == 0 || length != writing.len() || length > u32::MAX as usize {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let count = libc::nfds_t::try_from(length).map_err(|_| io::ErrorKind::InvalidInput)?;
    let mut rows = Vec::new();
    rows.try_reserve_exact(length).map_err(|_| io::ErrorKind::OutOfMemory)?;
    for (fd, &output) in descriptors.zip(writing) {
        if fd < 0 { return Err(io::Error::from_raw_os_error(libc::EBADF)); }
        rows.push(libc::pollfd { fd, events: if output { libc::POLLOUT } else { libc::POLLIN }, revents: 0 });
    }
    let start = Instant::now();
    let mut delay = timeout;
    let n = loop {
        // SAFETY: rows owns exactly count initialized pollfd records. The exclusive loan
        // lasts through this call. The caller holds the descriptor leases throughout.
        let n = unsafe { libc::poll(rows.as_mut_ptr(), count, delay) };
        if n >= 0 { break n; }
        let error = io::Error::last_os_error();
        if error.kind() != io::ErrorKind::Interrupted { return Err(error); }
        delay = remaining(timeout, start.elapsed());
    };
    let mut indices = Vec::new();
    indices.try_reserve_exact(n as usize).map_err(|_| io::ErrorKind::OutOfMemory)?;
    for (index, row) in rows.iter().enumerate() {
        if row.revents != 0 { indices.push(index as u32); }
    }
    Ok(indices)
}

pub fn descriptors(fds: &[i32], writing: &[bool], timeout: i32) -> io::Result<Vec<u32>> {
    ready(fds.iter().copied(), writing, timeout)
}

pub fn leases(items: &[Lease], writing: &[bool], timeout: i32) -> io::Result<Vec<u32>> {
    ready(items.iter().map(Lease::descriptor), writing, timeout)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::fd::AsRawFd;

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
    fn repeated_file_directions_and_pipe_hangup_stay_in_input_order() {
        let file = std::fs::File::open(concat!(env!("CARGO_MANIFEST_DIR"), "/Cargo.toml")).unwrap();
        let fd = file.as_raw_fd();
        let (input, output) = io::pipe().unwrap();
        let fds = [fd, input.as_raw_fd(), fd, fd];
        let mask = [false, false, true, false];
        assert_eq!(descriptors(&fds, &mask, 0).unwrap(), [0, 2, 3]);
        drop(output);
        assert_eq!(descriptors(&fds, &mask, 0).unwrap(), [0, 1, 2, 3]);
    }

    #[test]
    fn interruptions_use_a_single_deadline_and_round_up() {
        assert_eq!(remaining(-1, Duration::MAX), -1);
        assert_eq!(remaining(0, Duration::ZERO), 0);
        assert_eq!(remaining(2, Duration::from_nanos(999_999)), 2);
        assert_eq!(remaining(2, Duration::from_millis(1)), 1);
        assert_eq!(remaining(2, Duration::from_secs(1)), 0);
    }
}

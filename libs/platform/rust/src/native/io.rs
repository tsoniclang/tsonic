use std::fs::File;
use std::io::{self, ErrorKind};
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

pub fn close(port: &Endpoint) -> io::Result<()> {
    let owner = port.0.lock().unwrap_or_else(|e| e.into_inner()).take();
    drop(owner.ok_or_else(closed)?);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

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

// The kernel sees only monotonically allocated watch numbers. Zero is
// reserved for waking the loop from a different thread.
use crate::{Failure, Text, turns::Loop};
use std::cell::{Cell, RefCell};
use std::collections::{HashMap, VecDeque};
use std::io;
use std::os::fd::{AsRawFd, FromRawFd, OwnedFd, RawFd};
use std::rc::{Rc, Weak};
use std::time::Duration;

type Handler = Box<dyn FnMut() -> Result<bool, Failure>>;

fn owned(fd: RawFd) -> io::Result<OwnedFd> {
    if fd < 0 { return Err(io::Error::last_os_error()); }
    // All callers pass a freshly allocated descriptor.
    Ok(unsafe { OwnedFd::from_raw_fd(fd) })
}

pub(crate) struct Kernel {
    queue: OwnedFd,
    wake: OwnedFd,
    #[cfg(target_os = "macos")]
    writer: OwnedFd,
}

#[cfg(target_os = "linux")]
fn interest(write: bool) -> i32 {
    if write { libc::EPOLLOUT } else { libc::EPOLLIN }
}

#[cfg(target_os = "linux")]
impl Kernel {
    pub fn new() -> io::Result<Self> {
        // Creation takes scalar flags and returns fresh descriptors. Both control
        // and wait receive one live event slot. The kernel copies the numeric
        // watch token and retains no pointer to the slot.
        let queue = owned(unsafe { libc::epoll_create1(libc::EPOLL_CLOEXEC) })?;
        let wake = owned(unsafe { libc::eventfd(0, libc::EFD_CLOEXEC | libc::EFD_NONBLOCK) })?;
        let kernel = Self { queue, wake };
        kernel.change(kernel.wake.as_raw_fd(), false, 0, true, None)?;
        Ok(kernel)
    }

    fn change(&self, fd: RawFd, write: bool, id: usize, add: bool, other: Option<usize>) -> io::Result<()> {
        let (op, mask, token) = match (add, other) {
            (true, None) => (libc::EPOLL_CTL_ADD, interest(write), id),
            (true, Some(_)) => (libc::EPOLL_CTL_MOD, libc::EPOLLIN | libc::EPOLLOUT, id),
            (false, Some(next)) => (libc::EPOLL_CTL_MOD, interest(!write), next),
            (false, None) => (libc::EPOLL_CTL_DEL, 0, 0),
        };
        let mask = if token == 0 { mask } else { mask | libc::EPOLLONESHOT };
        let mut event = libc::epoll_event { events: mask as u32, u64: token as u64 };
        let mut control = |operation| {
            // The kernel copies a complete event containing only a generation token.
            let n = unsafe { libc::epoll_ctl(self.queue.as_raw_fd(), operation, fd, &mut event) };
            if n < 0 { Err(io::Error::last_os_error()) } else { Ok(()) }
        };
        if op == libc::EPOLL_CTL_ADD && id != 0 {
            // A completed wait remains disarmed. The kernel discards it at
            // final close, so ENOENT also covers reuse of the descriptor number.
            match control(libc::EPOLL_CTL_MOD) {
                Err(e) if e.raw_os_error() == Some(libc::ENOENT) => (),
                result => return result,
            }
        }
        control(op)
    }

    fn receive(&self, poller: &Poller, delay: Option<Duration>) -> io::Result<Option<usize>> {
        let ms = delay.map_or(-1, |d| d.as_nanos().div_ceil(1_000_000).min(i32::MAX as u128) as i32);
        let mut event = libc::epoll_event { events: 0, u64: 0 };
        let n = unsafe { libc::epoll_wait(self.queue.as_raw_fd(), &mut event, 1, ms) };
        if n < 0 { return Err(io::Error::last_os_error()); }
        if n == 0 { return Ok(None); }
        let id = event.u64 as usize;
        if id == 0 { return Ok(Some(0)); }
        let entries = poller.entries.borrow();
        let Some(entry) = entries.get(&id) else { return Ok(None) };
        let (fd, write) = entry.key;
        let flags = event.events as i32;
        let ready = |w| flags & (interest(w) | libc::EPOLLERR | libc::EPOLLHUP) != 0;
        if ready(!write) {
            if let Some(other) = poller.keys.borrow().get(&(fd, !write)) {
                if !ready(write) { return Ok(Some(*other)); }
                poller.pending.borrow_mut().push_back(*other);
            }
        }
        Ok(Some(id))
    }

    fn output(&self) -> RawFd { self.wake.as_raw_fd() }
}

#[cfg(target_os = "macos")]
impl Kernel {
    pub fn new() -> io::Result<Self> {
        // The pipe has room for both returned descriptors. Adopt only after
        // success. The fcntl setters take integer flags on those live handles.
        let queue = owned(unsafe { libc::kqueue() })?;
        let mut ends = [-1; 2];
        if unsafe { libc::pipe(ends.as_mut_ptr()) } < 0 { return Err(io::Error::last_os_error()); }
        let wake = owned(ends[0])?;
        let writer = owned(ends[1])?;
        for fd in [queue.as_raw_fd(), ends[0], ends[1]] {
            if unsafe { libc::fcntl(fd, libc::F_SETFD, libc::FD_CLOEXEC) } < 0 {
                return Err(io::Error::last_os_error());
            }
        }
        for fd in ends {
            if unsafe { libc::fcntl(fd, libc::F_SETFL, libc::O_NONBLOCK) } < 0 {
                return Err(io::Error::last_os_error());
            }
        }
        let kernel = Self { queue, wake, writer };
        kernel.change(ends[0], false, 0, true, None)?;
        Ok(kernel)
    }

    fn change(&self, fd: RawFd, write: bool, id: usize, add: bool, _other: Option<usize>) -> io::Result<()> {
        let event = libc::kevent {
            ident: fd as usize,
            filter: if write { libc::EVFILT_WRITE } else { libc::EVFILT_READ },
            flags: if add { libc::EV_ADD } else { libc::EV_DELETE },
            fflags: 0, data: 0, udata: id as *mut _,
        };
        // One initialized change, no output slots. udata is an opaque token.
        let n = unsafe {
            libc::kevent(self.queue.as_raw_fd(), &event, 1, std::ptr::null_mut(), 0, std::ptr::null())
        };
        if n < 0 { return Err(io::Error::last_os_error()); }
        Ok(())
    }

    fn receive(&self, _poller: &Poller, delay: Option<Duration>) -> io::Result<Option<usize>> {
        let timeout = delay.map(|d| libc::timespec {
            tv_sec: d.as_secs().min(i32::MAX as u64) as _, tv_nsec: d.subsec_nanos() as _,
        });
        // No changes, one writable event, and an optional timeout alive through
        // the call. Only a positive count initializes the output slot.
        let mut event = std::mem::MaybeUninit::<libc::kevent>::uninit();
        let n = unsafe {
            libc::kevent(self.queue.as_raw_fd(), std::ptr::null(), 0, event.as_mut_ptr(), 1,
                         timeout.as_ref().map_or(std::ptr::null(), |v| v))
        };
        if n < 0 { return Err(io::Error::last_os_error()); }
        Ok((n > 0).then(|| unsafe { event.assume_init().udata as usize }))
    }

    fn output(&self) -> RawFd { self.writer.as_raw_fd() }
}

impl Kernel {
    pub fn notify(&self) {
        let one = 1u64.to_ne_bytes();
        loop {
            // The owned descriptor stays live. The byte count covers exactly one.
            let n = unsafe { libc::write(self.output(), one.as_ptr().cast(), one.len()) };
            if n >= 0 { return; }
            match io::Error::last_os_error().kind() {
                io::ErrorKind::Interrupted => continue,
                io::ErrorKind::WouldBlock => return,
                _ => std::process::abort(),
            }
        }
    }

    pub fn wait(&self, poller: &Poller, delay: Option<Duration>) -> io::Result<Option<usize>> {
        match self.receive(poller, delay) {
            Ok(Some(0)) => {
                let mut bytes = [0u8; 512];
                // The descriptor is borrowed and bytes is writable for its full length.
                unsafe { libc::read(self.wake.as_raw_fd(), bytes.as_mut_ptr().cast(), bytes.len()); }
                Ok(None)
            }
            Err(error) if error.kind() == io::ErrorKind::Interrupted => Ok(None),
            other => other,
        }
    }
}

struct Entry {
    key: (RawFd, bool),
    handler: Rc<RefCell<Handler>>,
}

#[derive(Default)]
pub(crate) struct Poller {
    pub idle: Cell<Duration>,
    next: Cell<usize>,
    entries: RefCell<HashMap<usize, Entry>>,
    keys: RefCell<HashMap<(RawFd, bool), usize>>,
    pending: RefCell<VecDeque<usize>>,
}

#[derive(Clone)]
pub struct Watch {
    owner: Weak<Loop>,
    id: usize,
}

impl Watch {
    pub fn cancel(&self) {
        if let Some(owner) = self.owner.upgrade() { owner.poller.remove(&owner, self.id, false); }
    }
}

fn failure(error: io::Error) -> Failure { crate::fault::from_native(error, "watch") }

impl Poller {
    pub fn block<T>(&self, wait: impl FnOnce() -> T) -> T {
        let start = std::time::Instant::now();
        let result = wait();
        self.idle.set(self.idle.get().saturating_add(start.elapsed()));
        result
    }

    pub fn active(&self) -> bool { !self.entries.borrow().is_empty() }

    pub fn next_pending(&self) -> Option<usize> { self.pending.borrow_mut().pop_front() }

    fn remove(&self, owner: &Loop, id: usize, fired: bool) {
        let Some(entry) = self.entries.borrow_mut().remove(&id) else { return };
        let mut keys = self.keys.borrow_mut();
        if keys.get(&entry.key) != Some(&id) { return; }
        keys.remove(&entry.key);
        let (fd, write) = entry.key;
        let other = keys.get(&(fd, !write)).copied();
        drop(keys);
        if cfg!(target_os = "linux") && fired && other.is_none() { return; }
        let kernel = owner.inbox.kernel().expect("registered descriptor");
        if let Err(error) = kernel.change(fd, write, id, false, other) {
            let message = format!("Cannot unregister descriptor {fd}: {error}. Cancel or interrupt before close or replacement");
            owner.unhandled(Failure::new(message.as_str().into(), "watch"));
        }
    }

    pub fn finish(&self, owner: &Loop) {
        loop {
            let id = self.entries.borrow().keys().next().copied();
            let Some(id) = id else { break };
            self.remove(owner, id, false);
        }
    }

    pub fn fire(&self, owner: &Loop, id: usize) -> Result<(), Failure> {
        let current = self.entries.borrow().get(&id).map(|entry| (entry.key, entry.handler.clone()));
        let Some((key, handler)) = current else { return Ok(()) };
        let result = crate::native(|| handler.borrow_mut()());
        let registered = self.keys.borrow().get(&key) == Some(&id);
        if !registered || !matches!(result, Ok(true)) {
            self.remove(owner, id, true);
        } else if cfg!(target_os = "linux") {
            let other = self.keys.borrow().get(&(key.0, !key.1)).copied();
            owner.inbox.kernel().map_err(failure)?.change(key.0, key.1, id, true, other).map_err(failure)?;
        }
        result.map(drop)
    }
}

pub fn watch(
    fd: RawFd, writable: bool, handler: impl FnMut() -> Result<bool, Failure> + 'static,
) -> Result<Watch, Failure> {
    let owner = Loop::current("watch")?;
    let poller = &owner.poller;
    let key = (fd, writable);
    if poller.keys.borrow().contains_key(&key) {
        return Err(Failure::new(Text::literal("Descriptor already has a waiter"), "watch"));
    }
    let other = poller.keys.borrow().get(&(fd, !writable)).copied();
    let id = poller.next.get().checked_add(1).unwrap_or_else(|| std::process::abort());
    poller.next.set(id);
    let kernel = owner.inbox.kernel().map_err(failure)?;
    kernel.change(fd, writable, id, true, other).map_err(failure)?;
    let entry = Entry { key, handler: Rc::new(RefCell::new(Box::new(handler))) };
    poller.keys.borrow_mut().insert(key, id);
    poller.entries.borrow_mut().insert(id, entry);
    Ok(Watch { owner: Rc::downgrade(&owner), id })
}

pub fn interrupt(fd: RawFd) -> Result<(), Failure> {
    let owner = Loop::current("interrupt")?;
    for write in [false, true] {
        let mut keys = owner.poller.keys.borrow_mut();
        if let Some(id) = keys.remove(&(fd, write)) {
            let other = keys.get(&(fd, !write)).copied();
            owner.poller.pending.borrow_mut().push_back(id);
            owner.inbox.kernel().map_err(failure)?.change(fd, write, id, false, other).map_err(failure)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::wait;
    use std::io::Write;
    use std::os::unix::net::UnixStream;

    #[test]
    fn unannounced_close_is_a_watch_failure_even_on_future_drop() {
        let (reader, _peer) = UnixStream::pair().unwrap();
        let fd = reader.as_raw_fd();
        let error = wait::finish(async move {
            let next = wait::readable(fd)?;
            drop(reader);
            drop(next);
            Ok(())
        }).unwrap_err();
        assert!(error.to_string().contains(&format!("Cannot unregister descriptor {fd}")));
    }

    #[test]
    fn one_wait_per_direction() {
        let (a, mut b) = UnixStream::pair().unwrap();
        let fd = a.as_raw_fd();
        wait::finish(async {
            let read = wait::readable(fd)?;
            assert!(wait::readable(fd).is_err());
            wait::writable(fd)?.await?;
            b.write_all(b"x").unwrap();
            read.await?;
            Ok(())
        }).unwrap();
    }

    #[test]
    fn interrupted_registration_cannot_fire_its_replacement() {
        let (a, _b) = UnixStream::pair().unwrap();
        let fd = a.as_raw_fd();
        wait::finish(async {
            let previous = watch(fd, false, || panic!("stale"))?;
            interrupt(fd)?;
            previous.cancel();
            let replacement = watch(fd, false, || panic!("not readable"))?;
            wait::writable(fd)?.await?;
            replacement.cancel();
            let pending = wait::readable(fd)?;
            interrupt(fd)?;
            pending.await
        }).unwrap();
    }

    #[test]
    fn interrupt_frees_both_keys_before_dispatch() {
        let (a, _b) = UnixStream::pair().unwrap();
        let fd = a.as_raw_fd();
        wait::finish(async {
            let old = wait::readable(fd)?;
            let write = wait::writable(fd)?;
            interrupt(fd)?;
            let next = wait::readable(fd)?;
            let next_write = wait::writable(fd)?;
            drop(write);
            assert!(wait::writable(fd).is_err());
            old.await?;
            assert!(wait::readable(fd).is_err());
            interrupt(fd)?;
            next.await?;
            next_write.await
        }).unwrap();
    }

    #[test]
    fn ready_both_directions_survive_either_registration_order() {
        for writing in [true, false] {
            let (stream, mut peer) = UnixStream::pair().unwrap();
            let fd = stream.as_raw_fd();
            wait::finish(async {
                peer.write_all(b"x").unwrap();
                let first = if writing { wait::writable(fd)? } else { wait::readable(fd)? };
                let second = if writing { wait::readable(fd)? } else { wait::writable(fd)? };
                first.await?;
                second.await
            }).unwrap();
        }
    }

    #[test]
    fn interrupt_before_close_and_immediate_descriptor_reuse() {
        let (old, _peer) = UnixStream::pair().unwrap();
        let (new, mut writer) = UnixStream::pair().unwrap();
        let fd = old.as_raw_fd();
        wait::finish(async {
            let read = wait::readable(fd)?;
            let write = wait::writable(fd)?;
            interrupt(fd)?;
            // Both descriptors are live and distinct. dup2 closes the old
            // socket and atomically replaces it, still owned by old.
            assert_eq!(unsafe { libc::dup2(new.as_raw_fd(), fd) }, fd);
            let replacement = wait::readable(fd)?;
            read.await?;
            write.await?;
            assert!(wait::readable(fd).is_err());
            writer.write_all(b"x").unwrap();
            replacement.await
        }).unwrap();
    }

    #[test]
    fn persistent_handler_rearms_until_it_reports_an_error() {
        let (stream, _peer) = UnixStream::pair().unwrap();
        let fd = stream.as_raw_fd();
        let error = wait::finish(async {
            let mut first = true;
            watch(fd, true, move || {
                if first { first = false; return Ok(true); }
                Err(Failure::new(Text::literal("rearmed"), "second"))
            })?;
            wait::readable(fd)?.await
        }).unwrap_err();
        assert_eq!(error.place(), Some("second"));
    }

    #[test]
    fn peer_close_and_worker_wakeup() {
        let _group = crate::pool::test_workers();
        let (a, b) = UnixStream::pair().unwrap();
        wait::finish(async {
            let read = wait::readable(a.as_raw_fd())?;
            assert_eq!(wait::work(|| 123)?.await, 123);
            drop(b);
            read.await
        }).unwrap();
    }

    #[test]
    fn dropped_future_removes_interest_and_handler_error_reaches_loop() {
        let (a, _b) = UnixStream::pair().unwrap();
        let fd = a.as_raw_fd();
        let result = wait::finish(async {
            drop(wait::writable(fd)?);
            watch(fd, true, || Err(Failure::new(Text::literal("handler"), "write")))?;
            wait::readable(fd)?.await
        });
        assert_eq!(result.unwrap_err().place(), Some("write"));
    }
}

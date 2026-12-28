use std::io;
use std::sync::atomic::{AtomicI32, Ordering};

static WRITE: [AtomicI32; 128] = [const { AtomicI32::new(-1) }; 128];

extern "C" fn notify(n: i32) {
    let Some(slot) = WRITE.get(n as usize) else { return };
    unsafe {
        #[cfg(target_os = "linux")]
        let errno = libc::__errno_location();
        #[cfg(target_os = "macos")]
        let errno = libc::__error();
        let saved = *errno;
        let fd = slot.load(Ordering::Acquire);
        if fd >= 0 {
            let byte = 1u8;
            libc::write(fd, (&byte as *const u8).cast(), 1);
        }
        *errno = saved;
    }
}

// Caller holds the slot lock and owns both pipe ends permanently.
pub(crate) fn install(n: i32, fd: i32) -> io::Result<libc::sigaction> {
    unsafe {
        let mut act: libc::sigaction = std::mem::zeroed();
        let mut old: libc::sigaction = std::mem::zeroed();
        act.sa_sigaction = notify as *const () as libc::sighandler_t;
        act.sa_flags = libc::SA_RESTART | libc::SA_ONSTACK;
        if libc::sigfillset(&mut act.sa_mask) != 0 {
            return Err(io::Error::last_os_error());
        }
        WRITE[n as usize].store(fd, Ordering::Release);
        if libc::sigaction(n, &act, &mut old) != 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(old)
    }
}

pub(crate) fn restore(n: i32, old: &libc::sigaction) -> io::Result<()> {
    if unsafe { libc::sigaction(n, old, std::ptr::null_mut()) } != 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}

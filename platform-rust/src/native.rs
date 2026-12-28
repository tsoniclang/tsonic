use std::io as sys_io;
use std::io::Error;
use std::os::unix::process::CommandExt;
use std::process::Command;
use std::sync::atomic::{AtomicI32, Ordering};

pub mod word_ops;
#[path = "../native/allocation.rs"]
pub mod allocation;
#[path = "../native/hash.rs"]
pub mod hash;
#[path = "../native/io.rs"]
pub mod io;
#[path = "../native/pointers.rs"]
pub mod pointers;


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

pub struct Previous(libc::sigaction);
// Caller holds the slot lock and owns both pipe ends permanently.
pub fn install(n: i32, fd: i32) -> sys_io::Result<Previous> {
    unsafe {
        let mut act: libc::sigaction = std::mem::zeroed();
        let mut old: libc::sigaction = std::mem::zeroed();
        act.sa_sigaction = notify as *const () as libc::sighandler_t;
        act.sa_flags = libc::SA_RESTART | libc::SA_ONSTACK;
        if libc::sigfillset(&mut act.sa_mask) != 0 {
            return Err(sys_io::Error::last_os_error());
        }
        WRITE[n as usize].store(fd, Ordering::Release);
        if libc::sigaction(n, &act, &mut old) != 0 {
            return Err(sys_io::Error::last_os_error());
        }
        Ok(Previous(old))
    }
}

pub fn restore(n: i32, old: &Previous) -> sys_io::Result<()> {
    if unsafe { libc::sigaction(n, &old.0, std::ptr::null_mut()) } != 0 {
        return Err(sys_io::Error::last_os_error());
    }
    Ok(())
}

pub fn prepare(command: &mut Command, source: i32, detached: bool) {
    // Only simple system calls run between creating and starting the process.
    unsafe {
        command.pre_exec(move || {
            if detached && libc::setsid() < 0 { return Err(Error::last_os_error()); }
            if source >= 0 && libc::dup2(source, 3) < 0 { return Err(Error::last_os_error()); }
            Ok(())
        });
    }
}

#[path = "../native/threads.rs"]
pub mod threads;
#[path = "../native/loop.rs"]
pub mod r#loop;
#[path = "../native/diagnostics.rs"]
pub mod diagnostics;
#[path = "../native/interop.rs"]
pub mod interop;
#[path = "../native/text.rs"]
pub mod text;

use std::sync::atomic::{fence, Ordering};

pub fn byte_size<T>() -> u64 { std::mem::size_of::<T>() as u64 }
pub fn byte_alignment<T>() -> u64 { std::mem::align_of::<T>() as u64 }

pub fn from_address(address: u64) -> crate::pointers::Pointer<u8> {
    let raw = std::ptr::with_exposed_provenance_mut::<u8>(address as usize);
    std::ptr::NonNull::new(raw).expect("mappedAddress requires a nonzero address")
}

// Each caller supplies a valid aligned word for exactly this access.
pub unsafe fn read_i8(p: *const i8) -> i8 { unsafe { std::ptr::read_volatile(p) } }
pub unsafe fn write_i8(p: *mut i8, value: i8) { unsafe { std::ptr::write_volatile(p, value) } }
pub unsafe fn read_u8(p: *const u8) -> u8 { unsafe { std::ptr::read_volatile(p) } }
pub unsafe fn write_u8(p: *mut u8, value: u8) { unsafe { std::ptr::write_volatile(p, value) } }
pub unsafe fn read_i16(p: *const i16) -> i16 { unsafe { std::ptr::read_volatile(p) } }
pub unsafe fn write_i16(p: *mut i16, value: i16) { unsafe { std::ptr::write_volatile(p, value) } }
pub unsafe fn read_u16(p: *const u16) -> u16 { unsafe { std::ptr::read_volatile(p) } }
pub unsafe fn write_u16(p: *mut u16, value: u16) { unsafe { std::ptr::write_volatile(p, value) } }
pub unsafe fn read_i32(p: *const i32) -> i32 { unsafe { std::ptr::read_volatile(p) } }
pub unsafe fn write_i32(p: *mut i32, value: i32) { unsafe { std::ptr::write_volatile(p, value) } }
pub unsafe fn read_u32(p: *const u32) -> u32 { unsafe { std::ptr::read_volatile(p) } }
pub unsafe fn write_u32(p: *mut u32, value: u32) { unsafe { std::ptr::write_volatile(p, value) } }
pub unsafe fn read_i64(p: *const i64) -> i64 { unsafe { std::ptr::read_volatile(p) } }
pub unsafe fn write_i64(p: *mut i64, value: i64) { unsafe { std::ptr::write_volatile(p, value) } }
pub unsafe fn read_u64(p: *const u64) -> u64 { unsafe { std::ptr::read_volatile(p) } }
pub unsafe fn write_u64(p: *mut u64, value: u64) { unsafe { std::ptr::write_volatile(p, value) } }

pub fn fence_acquire() { fence(Ordering::Acquire); }
pub fn fence_release() { fence(Ordering::Release); }
pub fn fence_acquire_release() { fence(Ordering::AcqRel); }
pub fn fence_sequential() { fence(Ordering::SeqCst); }

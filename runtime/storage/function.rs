use crate::{Failure, Release, Step, Steps, TryRelease};

// Only the generated adapter can establish the correspondence between the
// erased pointer, the typed function entry and the storage-specific release.
pub struct Code<F: 'static> {
    pub call: F,
    pub release: unsafe fn(*mut (), Option<&mut Steps>) -> Result<(), Failure>,
}

pub struct Function<F: 'static> {
    environment: *mut (),
    code: &'static Code<F>,
}

impl<F: 'static> Function<F> {
    pub fn environment(&self) -> *mut () { self.environment }
    pub fn call(&self) -> &F { &self.code.call }

    /// # Safety
    /// Both entries must accept a null environment.
    pub const unsafe fn plain(code: &'static Code<F>) -> Self {
        Self { environment: std::ptr::null_mut(), code }
    }

    /// # Safety
    /// The table must call through T and release with end::<T>. The address
    /// must be exclusive, uninitialized and stable through that release.
    pub unsafe fn local<T>(at: *mut T, value: T, code: &'static Code<F>) -> Self {
        unsafe { at.write(value); }
        Self { environment: at.cast(), code }
    }

    /// # Safety
    /// The table must call through T and release with free::<T>.
    pub unsafe fn owned<T>(value: T, code: &'static Code<F>) -> Self {
        Self { environment: Box::into_raw(Box::new(value)).cast(), code }
    }
}

impl<F> Release for Function<F> {
    fn release(self) { self.try_release().expect("infallible environment release"); }
}

impl<F> TryRelease for Function<F> {
    fn try_release(self) -> Result<(), Failure> { unsafe { (self.code.release)(self.environment, None) } }
}

unsafe impl<F> Step for Function<F> {
    unsafe fn step(at: *mut Self, steps: &mut Steps) -> Result<(), Failure> {
        let value = unsafe { at.read() };
        unsafe { (value.code.release)(value.environment, Some(steps)) }
    }
}

pub fn nothing(_: *mut (), _: Option<&mut Steps>) -> Result<(), Failure> { Ok(()) }

/// # Safety
/// The caller owns the initialized T in a live frame and ends it once.
pub unsafe fn end<T: TryRelease>(at: *mut (), _: Option<&mut Steps>) -> Result<(), Failure> {
    let value = unsafe { at.cast::<T>().read() };
    value.try_release()
}

/// # Safety
/// The caller owns the initialized allocation returned by owned::<T>.
pub unsafe fn free<T: TryRelease>(at: *mut (), _: Option<&mut Steps>) -> Result<(), Failure> {
    let value = unsafe { Box::from_raw(at.cast::<T>()) };
    (*value).try_release()
}

/// # Safety
/// The frame owns this initialized capture until the walk finishes.
pub unsafe fn end_steps<T: Step + TryRelease>(at: *mut (), steps: Option<&mut Steps>) -> Result<(), Failure> {
    if let Some(walk) = steps {
        unsafe { walk.visit(at.cast::<T>()) };
        Ok(())
    } else {
        unsafe { end::<T>(at, None) }
    }
}

/// # Safety
/// The caller transfers the unique allocation made by owned::<T>.
pub unsafe fn free_steps<T: Step + TryRelease + 'static>(at: *mut (), steps: Option<&mut Steps>) -> Result<(), Failure> {
    if let Some(walk) = steps {
        walk.boxed(unsafe { Box::from_raw(at.cast::<T>()) });
        Ok(())
    } else {
        unsafe { free::<T>(at, None) }
    }
}

/// Ownership follows the native closure, which may never be called.
pub struct Held<F: 'static>(Option<Function<F>>);

impl<F> Held<F> {
    pub fn new(function: Function<F>) -> Self { Self(Some(function)) }
    pub fn function(&self) -> &Function<F> { self.0.as_ref().unwrap() }
}

impl<F> Drop for Held<F> {
    fn drop(&mut self) {
        if let Some(function) = self.0.take() {
            if let Err(error) = function.try_release() {
                match crate::turns::Loop::current("callback") {
                    Ok(turns) => turns.unhandled(error),
                    Err(_) => {
                        eprintln!("{error}");
                        std::process::abort();
                    }
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    type Unary = Function<unsafe fn(*mut (), i32) -> Result<i32, crate::Failure>>;
    fn next(value: i32) -> i32 { value.wrapping_add(1) }

    #[test]
    fn declared_entry_and_arrow_share_one_signature() {
        let f = unsafe { Unary::plain(&Code { call: |_, x| Ok(next(x)), release: nothing }) };
        let g = unsafe { Unary::plain(&Code { call: |_, x| Ok(-x), release: nothing }) };
        for (function, expected) in [(f, 4), (g, -3)] {
            let result = unsafe { (function.call())(function.environment(), 3) };
            assert_eq!(result.unwrap(), expected);
            function.release();
        }
        assert_eq!(size_of::<Option<Unary>>(), size_of::<usize>() * 2);
    }

    struct Captures(*mut i32);
    impl TryRelease for Captures {
        fn try_release(self) -> Result<(), Failure> { unsafe { *self.0 += 1; } Ok(()) }
    }

    fn add(at: *mut Captures, n: i32) -> i32 {
        unsafe { *(*at).0 += n; *(*at).0 }
    }

    #[test]
    fn owned_callback_releases_when_the_native_closure_is_dropped() {
        let mut released = 0;
        let function = unsafe {
            Unary::owned(Captures(&mut released), &Code {
                call: |env, x| Ok(add(env.cast(), x)),
                release: free::<Captures>,
            })
        };
        let held = Held::new(function);
        let callback = move |x| unsafe {
            let function = held.function();
            (function.call())(function.environment(), x)
        };
        assert_eq!(callback(3).unwrap(), 3);
        assert_eq!(callback(2).unwrap(), 5);
        drop(callback);
        assert_eq!(released, 6);
    }

    #[test]
    fn release_a_borrowed_capture_in_either_storage() {
        let mut sum = 0;
        let mut space = crate::Space::<Captures>::new();
        unsafe {
            let f = Unary::local(space.at(), Captures(&raw mut sum), &Code {
                call: |env, x| Ok(add(env.cast(), x)), release: end::<Captures>,
            });
            assert_eq!((f.call())(f.environment(), 3).unwrap(), 3);
            f.release();
            let g = Unary::owned(Captures(&raw mut sum), &Code {
                call: |env, x| Ok(add(env.cast(), x)), release: free::<Captures>,
            });
            assert_eq!((g.call())(g.environment(), 2).unwrap(), 6);
            g.release();
        }
        assert_eq!(sum, 7);
    }
}

#[cfg(test)]
mod walks {
    use super::*;

    type Action = Function<unsafe fn(*mut ())>;

    struct Chain {
        next: Option<Action>,
        visited: *mut usize,
    }

    impl TryRelease for Chain {
        fn try_release(self) -> Result<(), Failure> { crate::release_steps(self) }
    }

    unsafe impl Step for Chain {
        unsafe fn step(at: *mut Self, steps: &mut Steps) -> Result<(), Failure> {
            unsafe {
                *(*at).visited += 1;
                steps.visit(&raw mut (*at).next);
            }
            Ok(())
        }
    }

    #[test]
    fn frame_and_box_share_one_walk() {
        let mut count = 0;
        let mut next = None;
        for _ in 0..300_000 {
            let value = Chain { next, visited: &raw mut count };
            next = Some(unsafe {
                Action::owned(value, &Code { call: |_| {}, release: free_steps::<Chain> })
            });
        }
        let value = Chain { next, visited: &raw mut count };
        let mut storage = crate::Space::<Chain>::new();
        let head = unsafe {
            Action::local(storage.at(), value, &Code { call: |_| {}, release: end_steps::<Chain> })
        };
        crate::release_steps(head).unwrap();
        assert_eq!(count, 300_001);
    }
}

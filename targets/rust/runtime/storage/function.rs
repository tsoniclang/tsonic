use crate::{Failure, Release, Step, Steps, TryRelease, TryReleaseWith};

// Only the generated adapter can establish the correspondence between the
// erased pointer, the typed function entry and the storage-specific release.
pub type End = unsafe fn(*mut (), Option<&mut Steps>) -> Result<(), Failure>;
pub type EndWith<E> = for<'a> unsafe fn(*mut (), Option<&mut Steps<&'a E>>, &'a E) -> Result<(), Failure>;

pub struct Code<F: 'static, R: 'static = End> {
    pub call: F,
    pub release: R,
}

pub struct Function<F: 'static, R: 'static = End> {
    environment: *mut (),
    code: &'static Code<F, R>,
}

impl<F: 'static, R: 'static> Function<F, R> {
    pub fn environment(&self) -> *mut () { self.environment }
    pub fn call(&self) -> &F { &self.code.call }

    /// # Safety
    /// Both entries must accept a null environment.
    pub const unsafe fn plain(code: &'static Code<F, R>) -> Self {
        Self { environment: std::ptr::null_mut(), code }
    }

    /// # Safety
    /// The table must call through T and release with end::<T>. The address
    /// must be exclusive, uninitialized and stable through that release.
    pub unsafe fn local<T>(at: *mut T, value: T, code: &'static Code<F, R>) -> Self {
        unsafe { at.write(value); }
        Self { environment: at.cast(), code }
    }

    /// # Safety
    /// The table must call through T and release with free::<T>.
    pub unsafe fn owned<T>(value: T, code: &'static Code<F, R>) -> Self {
        Self { environment: Box::into_raw(Box::new(value)).cast(), code }
    }
}

impl<F> Release for Function<F> {
    fn release(self) { self.try_release().expect("infallible environment release"); }
}

// Both paths consume the unique handle. Construction paired this pointer
// with its release entry and storage policy. A queued step reads the
// handle once and forwards the active walk to the same entry.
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

// The closed table receives the caller by borrow only during the end.
// As in the plain form, construction pairs the erased pointer and entry.
impl<F, E: 'static> crate::ReleaseWith<E> for Function<F, EndWith<E>> {
    fn release_with(self, executor: &E) {
        self.try_release_with(executor).expect("infallible environment release");
    }
}

impl<F, E: 'static> TryReleaseWith<E> for Function<F, EndWith<E>> {
    fn try_release_with(self, executor: &E) -> Result<(), Failure> {
        unsafe { (self.code.release)(self.environment, None, executor) }
    }
}

unsafe impl<'a, F, E: 'static> Step<&'a E> for Function<F, EndWith<E>> {
    unsafe fn step(at: *mut Self, steps: &mut Steps<&'a E>) -> Result<(), Failure> {
        let value = unsafe { at.read() };
        let executor = steps.executor();
        unsafe { (value.code.release)(value.environment, Some(steps), executor) }
    }
}

pub fn nothing_with<E>(_: *mut (), _: Option<&mut Steps<&E>>, _: &E) -> Result<(), Failure> { Ok(()) }

/// # Safety
/// The caller owns the initialized T in a live frame and ends it once.
pub unsafe fn end_with<T: TryReleaseWith<E>, E>(at: *mut (), _: Option<&mut Steps<&E>>, executor: &E) -> Result<(), Failure> {
    let value = unsafe { at.cast::<T>().read() };
    value.try_release_with(executor)
}

/// # Safety
/// The caller owns the initialized allocation returned by owned::<T>.
pub unsafe fn free_with<T: TryReleaseWith<E>, E>(at: *mut (), _: Option<&mut Steps<&E>>, executor: &E) -> Result<(), Failure> {
    let value = unsafe { Box::from_raw(at.cast::<T>()) };
    (*value).try_release_with(executor)
}

/// # Safety
/// The frame owns this initialized capture until the walk finishes.
pub unsafe fn end_steps_with<'a, T: for<'b> Step<&'b E> + TryReleaseWith<E>, E>(at: *mut (), steps: Option<&mut Steps<&'a E>>, executor: &'a E) -> Result<(), Failure> {
    if let Some(walk) = steps {
        unsafe { walk.visit(at.cast::<T>()) };
        Ok(())
    } else {
        unsafe { end_with::<T, E>(at, None, executor) }
    }
}

/// # Safety
/// The caller transfers the unique allocation made by owned::<T>.
pub unsafe fn free_steps_with<'a, T: for<'b> Step<&'b E> + TryReleaseWith<E> + 'static, E>(at: *mut (), steps: Option<&mut Steps<&'a E>>, executor: &'a E) -> Result<(), Failure> {
    if let Some(walk) = steps {
        walk.boxed(unsafe { Box::from_raw(at.cast::<T>()) });
        Ok(())
    } else {
        unsafe { free_with::<T, E>(at, None, executor) }
    }
}

/// Ownership follows the native closure, which may never be called.
pub struct Held<F: 'static>(crate::Owned<Function<F>>);

impl<F> Held<F> {
    pub fn new(function: Function<F>) -> Self {
        Self(crate::Owned::new(function, TryRelease::try_release))
    }
    pub fn function(&self) -> &Function<F> { self.0.get() }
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
        let depth = if cfg!(miri) { 1024 } else { 300_000 };
        for _ in 0..depth {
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
        assert_eq!(count, depth + 1);
    }
}

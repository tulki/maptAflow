/** Phone or computer by width (docs/design/v2 §1): `< 768px` is a phone. */
import { createSignal } from 'solid-js';

export const PHONE_MAX = 767;
const QUERY = `(max-width: ${PHONE_MAX}px)`;

const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY) : null;
const [phone, setPhone] = createSignal(media?.matches ?? false);
media?.addEventListener('change', (e) => setPhone(e.matches));

/** True on a phone-width screen; follows resizes and rotation. */
export const isPhone = phone;

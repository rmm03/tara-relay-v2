/** True in the build that ships inside the Android and iOS apps. */
export const IS_NATIVE = process.env.NEXT_PUBLIC_NATIVE === '1'

/** Capacitor serves the home page for any path without a file extension. */
export const pagePath = (path: '/demo' | '/saved') => (IS_NATIVE ? `${path}.html` : path)

/** Where links to share should point. Inside the phone apps the page's own address means nothing to anyone else. */
export const siteOrigin = () => (IS_NATIVE ? (process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/$/, '') : window.location.origin)

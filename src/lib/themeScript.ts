// Shared by the server layout and the client theme hook, so it stays a plain module.

/** Where the choice is kept, per browser: "light", "dark" or "system" (also when missing). */
export const THEME_KEY = 'theme'

/**
 * Runs in <head> before the page paints, so a dark page never flashes light.
 * "system" (or nothing saved) follows the computer's setting.
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='dark'||((!t||t==='system')&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`

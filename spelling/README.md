# Spell — English spelling practice

Static site (HTML/CSS/JS, no build). Works on GitHub Pages as is.

## Publish on GitHub Pages
1. Create a repo and push these files to the root of `main`.
2. Settings → Pages → Deploy from a branch → `main` / `/ (root)`.
3. Open `https://<user>.github.io/<repo>/`.

## Files
- `data/words.js`  word lists (1000 common, 5000 next, IELTS). Edit freely.
- `js/app.js`      routing, practice steps, sound, translation, custom list.
- `css/style.css`  theme; colors are CSS variables at the top (`--lav` etc.).

## Notes
- Sound uses the browser's built-in speech synthesis (US/UK toggle in the practice bar).
- Translation calls Google's public translate endpoint, falls back to MyMemory, and caches every word in localStorage.
- Progress, misspelled words and the custom list live in localStorage (per browser).

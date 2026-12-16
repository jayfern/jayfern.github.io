# Jay Fernando — personal site

## Structural notes for later

| file | page |
|---|---|
| `index.html` | launch page/about.
| `resume.html` | obviously resume.
| `shelf.html` | media shelf.
| `technical.html` | display for tech projects/dashboards.
| `theatre.html` | theatre portfolio.
| `blog.html` | link to substack (commented out of the menu right now).

edit sidebar using `partials/nav.html`, connects to (`js/main.js`),


## when adding stuff

***when adding books***: covers are fetched automatically when you commit a change to `data/books.json` (the hook in `.githooks/`), and added to the commit. If one can't be found the commit stops and says which: add `"cover": "<image url>"` to that item, or fix its title. To run it by hand: `cd scripts && npm run covers`. On a fresh clone, turn the hook on once with `git config core.hooksPath .githooks` (and `cd scripts && npm install`).

***uploading photos***: theatre photos go in `assets/theatre/<show>/`, tech project files in `assets/tech_projects/`.

***reuploading resume*** — put the new pdf in `assets/` and point the "Download CV" link in `resume.html` at it (it's `assets/JF_CV_Nov26.pdf` now).

***media shelf*** — edit `data/books.json`: `shelf` (books, with `author`), `albums` (`artist`), `shows` (`creator`), `movies` (`director`), each item with a `title` and `review`. optional: `"current": true` opens the shelf on that item; `"pages": 350` sets a book's spine width if the script can't find it.

***slot machine phrases*** — edit `data/lever.json`: each entry has the tagline `text` and the gray `hint`; they show in order, then loop.

***photo carousels*** — duplicate a `.carousel__slide` block inside
`.carousel__track` in `theatre.html` for more photos. The carousel
JS in `main.js` auto-detects however many slides exist — no other
changes needed.

***blog*** — `blog.html` is just a link to substack; change the url there. to put it back in the menu, uncomment its line in `partials/nav.html`.

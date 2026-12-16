# Jay Fernando — personal site

## Structural notes for later

|---|---|---|
| `index.html` | launch page/about.
| `resume.html` | obviously resume.
| `shelf.html` | media shelf.
| `technical.html` | display for tech projects/dashboards.
| `theatre.html` | theatre portfolio.
| `blog.html` | substack.

edit sidebar using `partials/nav.html`, connects to (`js/main.js`),


## when adding stuff

***when adding books***: you need to run cd scripts && npm run covers to update covers and posters
***uploading photos***: drop files into `assets/` 

```html
<div class="carousel__slide">
  <img src="assets/images/barepage-1.jpg" alt="Description of the photo">
  <span class="carousel__caption">Caption — production name, year</span>
</div>
```

***reuploading resume*** — switch out whatever is in `assets/resume.pdf`; 

***media shelf*** — edit `data/books.json`.

***photo carousels*** — duplicate a `.carousel__slide` block inside
`.carousel__track` in `theatre.html` for more photos. The carousel
JS in `main.js` auto-detects however many slides exist — no other
changes needed.

***blog embed*** in `js/main.js`, set `SITE_URL` to site's URL. 

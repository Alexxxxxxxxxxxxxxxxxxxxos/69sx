# the blog

- `/blog` and `/blog/<post>` are rendered by `api/blog.js`. styling is `site/blog.css`, the scroll fill is `site/blog.js`.
- `/write` is the private writing page. its source is here in `src/`, bundled into `site/write*.js`.
- posts, photos and the hashed password live in the private vercel blob store `69sx-blog`, not in this repo.

change the editor: `npm ci && npm run build`, then commit the new `site/write*.js` files.

run it all locally: `npm ci --prefix ../api`, `npm run dev`, then open `http://localhost:4321/write#setup=local`.

reset the password: make a new random code, put its sha-256 in the `BLOG_SETUP_HASH` setting on vercel, redeploy, then open `/write#setup=<the code>`. the old password stops working. posts aren't touched.

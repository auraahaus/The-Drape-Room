# The Drape Room

Website for The Drape Room, a luxury draped photo booth experience in Toronto & the GTA. Our 6×8, 8×10 or 10×10 ft draped set is styled to match any event's palette. Built for weddings, galas and brand activations. Live at [www.thedraperoom.ca](https://www.thedraperoom.ca).

## Stack

Plain HTML, CSS and JavaScript. No framework and no build step, so it loads fast and there's nothing to break.

| File | What it is |
| --- | --- |
| `index.html` | All page content. Edit text here. |
| `styles.css` | Design. Brand colours and fonts are at the top in `:root`. |
| `assets/site.js` | Colour swatches, fabric finishes, tour controls, enquiry form. |
| `assets/scene.js` | The 3D draped-room tour (WebGL, no libraries). |
| `assets/img/` | Fabric finish photos (velvet, satin, matte). |
| `api/inquiry.js` | Vercel serverless function that emails form enquiries. |
| `404.html` | Not-found page. |
| `og-image.png` | Image shown when the link is shared on social/text. |
| `robots.txt`, `sitemap.xml` | For Google. |
| `vercel.json` | Clean URLs and security headers. |

## Deploying on Vercel

1. `vercel.json` already sets the framework to **Other** (plain static site), so no build settings are needed. Don't add a root-level `main.js`, `index.js` or `server.js`: Vercel may treat it as a server app.
2. Push to `main`. Vercel deploys automatically.
3. Domains: `www.thedraperoom.ca` is the main address; `thedraperoom.ca` redirects to it.

## Enquiry form email

Until email is configured, the form opens the visitor's own email app with their details filled in, so no enquiry is lost.

To have enquiries arrive straight in your inbox:

1. Create a free account at [resend.com](https://resend.com) and create an API key.
2. In Vercel → Settings → Environment Variables, add:
   - `RESEND_API_KEY` = your key
   - `INQUIRY_TO` = the inbox for enquiries (defaults to `events@thedraperoom.ca`)
   - `INQUIRY_FROM` = e.g. `The Drape Room <events@thedraperoom.ca>` once you verify `thedraperoom.ca` in Resend (until then it sends from Resend's test address)
3. Redeploy.

## Changing the contact email

Search for `events@thedraperoom.ca` and replace it in `index.html`, `assets/site.js` and `api/inquiry.js`.

## After launch

- Add the site to [Google Search Console](https://search.google.com/search-console) and submit `https://www.thedraperoom.ca/sitemap.xml`.
- Once you have event photos, swap the fabric plates in **Society pages** and the lead photo on the **Front page** for real shots of the set.

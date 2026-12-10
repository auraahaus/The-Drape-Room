# The Drape Room

Website for The Drape Room, a luxury draped photo booth experience in Toronto & the GTA. Our 8×10 or 10×10 ft draped set is styled to match any event's palette. Built for weddings, galas and brand activations. Live at [thedraperoom.ca](https://thedraperoom.ca).

## Stack

Plain HTML, CSS and JavaScript. No framework and no build step, so it loads fast and there's nothing to break.

| File | What it is |
| --- | --- |
| `index.html` | All page content. Edit text here. |
| `styles.css` | Design. Brand colours and fonts are at the top in `:root`. |
| `assets/site.js` | Mobile menu, palette preview, enquiry form. |
| `api/inquiry.js` | Vercel serverless function that emails form enquiries. |
| `404.html` | Not-found page. |
| `og-image.png` | Image shown when the link is shared on social/text. |
| `robots.txt`, `sitemap.xml` | For Google. |
| `vercel.json` | Clean URLs and security headers. |

## Deploying on Vercel

1. `vercel.json` already sets the framework to **Other** (plain static site), so no build settings are needed. Don't add a root-level `main.js`, `index.js` or `server.js`: Vercel may treat it as a server app.
2. Push to `main`. Vercel deploys automatically.
3. Project Settings → Domains → add `thedraperoom.ca` and `www.thedraperoom.ca`, then add the DNS records Vercel shows you in GoDaddy.

## Enquiry form email

Until email is configured, the form opens the visitor's own email app with their details filled in, so no enquiry is lost.

To have enquiries arrive straight in your inbox:

1. Create a free account at [resend.com](https://resend.com) and create an API key.
2. In Vercel → Settings → Environment Variables, add:
   - `RESEND_API_KEY` = your key
   - `INQUIRY_TO` = the inbox for enquiries (defaults to `hq@auraahaus.ca`)
   - `INQUIRY_FROM` = e.g. `The Drape Room <enquiries@thedraperoom.ca>` once you verify `thedraperoom.ca` in Resend (until then it sends from Resend's test address)
3. Redeploy.

## Changing the contact email

Search for `hq@auraahaus.ca` and replace it in `index.html`, `assets/site.js` and `api/inquiry.js`.

## After launch

- Add the site to [Google Search Console](https://search.google.com/search-console) and submit `https://thedraperoom.ca/sitemap.xml`.
- Replace the illustrated room with real photos of the set once you have them.

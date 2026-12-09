# SHARWTABLE

SHARWTABLE is a browser-based app for scanning receipts, splitting bills, and tracking spending.

This repository is a snapshot of the static files served by the live Cloudflare Workers deployment. It does not contain the original development history, Cloudflare account settings, or user receipt data.

## Preview locally

The static site files are in `public/`. With Node.js and npm installed, run:

```sh
npx wrangler@4.172.1 dev
```

Open the localhost URL Wrangler prints. Use Wrangler rather than opening `index.html` as a file so clean URLs and the service worker work.

To check the deployment package without uploading anything:

```sh
npx wrangler@4.172.1 deploy --dry-run
```

The config targets `sharwtable-preview`, not the production Worker. Neither command above publishes a Worker or enables auto-deploy.

Live site: https://sharwtable.siddharthsiti.workers.dev/

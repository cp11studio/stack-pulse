# Baxri Insights articles

> **Setup prerequisite:** `/admin/` login will not work until the Cloudflare OAuth Worker is deployed, its secrets and GitHub OAuth App are configured, and the Worker URL in `admin/config.yml` matches `https://baxri-cms-oauth.cp11studio.workers.dev`. Complete this on a preview deployment before merging to `main`.

Articles are authored in the Decap CMS at `/admin/` and stored as Markdown in this folder.
The Cloudflare Pages build runs `npm run build`, generating static pages under `/insights/<slug>/`, refreshing the Insights listing, writing an RSS feed at `/insights/feed.xml`, and updating the main sitemap.

## Publishing workflow

1. Sign in to the Baxri CMS with the GitHub account that has write access to `cp11studio/stack-pulse`.
2. Create an Article, complete all required metadata, add the article body, and save it as a draft.
3. Review the draft in the CMS editorial workflow. Publishing creates a pull request; merge the approved change into `main` to trigger the existing Cloudflare Pages deployment.
4. After deployment, verify the article URL, Insights listing, sitemap, and RSS feed.

## Editorial requirements

- Use accurate, independently supportable claims. Cite official sources for current features, availability, and pricing.
- Do not claim hands-on testing unless Baxri actually performed it. Label illustrative UI images as illustrations, not real product screenshots.
- Write a useful original article, not a thin tool list. Explain use cases, limitations, pricing basis/date, privacy/security considerations, and who should choose each option.
- Use a descriptive featured-image alt text. Compress article images to WebP/AVIF before upload; avoid unnecessary large files.
- Keep the slug stable after publication. If a URL must change, add an explicit redirect before publishing.
- Fill SEO title and description naturally. Avoid keyword stuffing.

## Supported metadata

`title`, `slug`, `excerpt`, `category`, `author`, `date`, `last_modified_at`, `featured_image`, `featured_image_alt`, `featured_image_caption`, `seo_title`, `seo_description`, `tags`, `draft`, `accent_color`, `background_color`, `text_color`, and `layout_style`.

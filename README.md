# PDF Tools — Client-Side PDF Utility for OhMyHost

Merge, split/extract page ranges, rotate pages, add page numbers and diagonal watermarks, and download processed PDFs 100% locally in your browser — with zero server file uploads and zero database overhead.

This template is independent software under the MIT License. It is not affiliated with, endorsed by, or sponsored by Adobe, Smallpdf, or iLovePDF.

## One-Prompt Import into Your OhMyHost Workspace

Paste this prompt into your coding agent (Claude, ChatGPT, Codex, Cursor, or CLI):

> Import `https://github.com/amerged-org/ohmyhost-template-pdf-tools` into a new OhMyHost Free workspace project in my preferred region (ask me whether I want `eu` or `us`), deploy to production, and share the live URL.

## What It Includes

- **Zero server uploads:** Uses `pdf-lib` purely on the client (`src/pdfEngine.ts`). Files never leave the visitor's browser, with built-in sample PDF generation (`createSamplePdf`) for instant testing.
- **Static runtime (`ohmyhost.yaml`):** No database, no secrets, no idle compute, no `unsafe-eval`, and strict-CSP compatible.
- **Team & Company Login ready:** Restrict internal PDF workflows behind Okta, Google, or Microsoft Entra ID on a Paid workspace with [Company Login & Cloudflare Zero Trust](https://docs.ohmyho.st/company-login).

## Honest Gaps vs. SaaS PDF Suites

- Client-side only in v1: no OCR, server compression, PDF-to-Word conversion, or redaction (drawing boxes over text does not strip underlying PDF text).
- Encrypted/password-protected PDFs are rejected clearly instead of silently corrupted.

## Local Development & Verification

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
```

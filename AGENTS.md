# Agent Instructions

- Read `ohmyhost.yaml` and `src/pdfEngine.ts` before changing PDF tools or CSP headers.
- Ask the customer which **region** (`eu` or `us`) they want before calling `ohmyhost init` / `project_create` because the project region cannot be changed later.
- Keep `runtime.mode: static` without WebAssembly `eval`, external CDN scripts, or `functions.crons` so the Free deployment serves fast and costs zero background credits.
- Verify changes with `pnpm test && pnpm build` before deploying.

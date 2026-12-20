# Bimlint sandbox

The page at [nikola1davydov.github.io/bimlint](https://nikola1davydov.github.io/bimlint/): drop an IFC
file, choose requirements (built-in or a folder with `bimlint.yaml`), phase and discipline, check.
Everything runs in the browser — web-ifc reads the model in a Web Worker, `@bimlint/core` checks it
against files held in a `MemoryFs`. Nothing is uploaded.

```bash
npm ci                                # at the root of the repository
npm run build                         # the packages
npm run dev -w @bimlint/sandbox       # http://localhost:5173/bimlint/
npm run build -w @bimlint/sandbox     # dist/, served by GitHub Pages (.github/workflows/pages.yml)
```

`BASE=/ npm run build -w @bimlint/sandbox` builds it for the root of a host or a WebView (AnalyseTool).
The built-in profiles are the YAML files of `examples/bundesbau/profile` and the configuration of
`bimlint init`; the interface is German.

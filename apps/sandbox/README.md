# Bimlint sandbox

The page at [nikola1davydov.github.io/bimlint](https://nikola1davydov.github.io/bimlint/): which
parameters a model needs and what for. Choose requirements (built-in, or your own `bimlint.yaml`), switch
off what you do not need, add parameters of your own, and download the files made from them: Revit shared
parameters, Excel, IDS and `bimlint.yaml` itself. They are the files of `bimlint export`.

Below that, optionally, check an IFC file against the same requirements. Everything runs in the browser, in
a Web Worker: web-ifc reads the model, `@bimlint/core` checks it against files held in a `MemoryFs`. Nothing is uploaded.

```bash
npm ci                                # at the root of the repository
npm run build                         # the packages
npm run dev -w @bimlint/sandbox       # http://localhost:5173/bimlint/
npm run build -w @bimlint/sandbox     # dist/, served by GitHub Pages (.github/workflows/pages.yml)
```

`BASE=/ npm run build -w @bimlint/sandbox` builds it for the root of a host or a WebView (AnalyseTool).
The built-in profiles are the YAML files of `examples/bundesbau/profile` and the configuration of
`bimlint init`; the interface is German.

# Contributing

Thank you for helping. At this stage the most useful contributions are:

1. **Real requirements that the format cannot express.** Open an issue with the requirement (a
   reference to the document and section is enough; do not paste copyrighted text) and what you
   would expect to write.
2. **Comments on the specification and the decisions** in `docs/adr`.
3. **Profiles** for public requirement documents, once the profile repository opens.

## Pull requests

- One topic per pull request.
- A change to the format changes, in the same pull request: the specification, the schema, the
  examples and, where it is a decision, an ADR.
- `npm run validate` in `tools/validate` must pass.
- Write in English: code, comments, documentation, issues.

## Developer Certificate of Origin

Contributions are accepted under the [Developer Certificate of Origin](https://developercertificate.org/).
Sign off each commit to certify that you wrote it or have the right to submit it:

```bash
git commit -s -m "Describe the change"
```

This adds `Signed-off-by: Your Name <you@example.com>` to the commit message.

## Models and requirements of real projects

Never commit models, AIAs or other documents of real projects, yours or your employer's. Use
hand-written snapshots, as in `examples/`, or public sample models.

# Security

Augat is a static website with no server-side code, no accounts and no data collection. The main risks would be content injected into the page (cross-site scripting) or a weakness in the bundled libraries in `vendor/`. The site is served with a strict Content-Security-Policy (see [docs/drift.md](docs/drift.md)).

## Reporting a vulnerability

Please report security issues **privately** with GitHub's *Report a vulnerability* button (the repository's *Security* tab). Do not open a public issue. Include a description, steps to reproduce and, if possible, the affected browser and version.

You can expect an answer within two weeks. Fixed issues are listed in [CHANGELOG.md](CHANGELOG.md).

## Supported versions

Only the latest release is supported.

---

**På svenska:** rapportera säkerhetsproblem privat via knappen *Report a vulnerability* under fliken *Security* i förrådet på GitHub, inte i ett öppet ärende.

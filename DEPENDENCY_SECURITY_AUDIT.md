# Dependency security audit

Audit date: 2026-12-29

Source: `npm audit` after `npm ci` using the committed root lockfile.
The compatible, non-major `npm audit fix` updates are reflected in
`package-lock.json`. The remaining findings below are **not fixed**.

| Package | Installed | Severity | Affected range reported by npm | Fix indicated by npm |
|---|---:|---|---|---|
| `@firebase/firestore` (transitive) | 4.17.2 | High | Up to 4.20.0 in the affected release line | Upgrade the Firebase SDK to 13.5.1 |
| `@firebase/firestore-compat` (transitive) | 0.4.14 | High | Up to 0.4.18 | Upgrade the Firebase SDK to 13.5.1 |
| `@grpc/grpc-js` (transitive) | 1.9.16 | High | `<=1.13.5` | `>=1.13.6`; npm's dependency-level fix is Firebase 13.5.1 |
| `esbuild` (transitive) | 0.21.5 | Moderate | `<=0.24.2` | `>=0.25.0`; npm's toolchain-level fix is Vite 8.4.6 |
| `firebase` | 12.19.0 | High | Through 13.4.0 in the affected SDK dependency graph | 13.5.1 |
| `react-router` (transitive) | 6.30.6 | High | React Router 6 through 7.18.2, depending on advisory | `react-router-dom` 7.18.8 |
| `react-router-dom` | 6.30.6 | Moderate | Through 7.17.0 | 7.18.8 |
| `vite` | 5.4.21 | Critical | Through 6.4.5; individual advisories have narrower ranges | 8.4.6 |

## Summary

- Critical: 1
- High: 5
- Moderate: 2
- Low: 0
- Total npm audit findings: 8

The critical finding is in the Vite toolchain. It includes a network-exposed
development-server remote-code-execution advisory; use of a development
server on an untrusted network is not recommended. The other Vite findings
include Windows editor/argument handling and path/middleware issues.

The Firebase findings are in the client SDK's transitive dependency graph.
The React Router findings include redirect normalization, SSR hydration, and
route-matching denial-of-service advisories. This application uses the
client-side router; this does not establish that every advisory is reachable
in the deployed app.

## Remediation status and constraints

No major upgrades were applied. npm indicates that clearing the remaining
findings requires major upgrades to Firebase, Vite, and React Router. Those
changes require a separate compatibility review and validation; this report
does not claim the findings are fixed.

`npm ci` completed successfully against `package-lock.json`, confirming the
lockfile is consumable with the current `package.json`. The Functions package
declares Node.js 22; its unit tests were also run successfully with Node.js 22.

This report intentionally contains no API keys, credentials, or personal
contact information. Firebase API-key restrictions must be checked in Google
Cloud Console; they cannot be verified from this repository.

# Security Policy

## Reporting a vulnerability

Please **do not** open a public issue for a security problem.
Report it privately through [GitHub Security Advisories](https://github.com/tulki/maptAflow/security/advisories/new) ("Report a vulnerability" on the Security tab).

Say what the problem is, how to reproduce it and what it affects. We will reply as soon as we can and agree on a fix and disclosure with you.

## Scope

maptA has no server and no accounts: data lives in the browser (IndexedDB) and in `.mapta` files.
Relevant issues include, for example, a crafted `.mapta` file or pasted AI answer that runs code or corrupts data, and anything that sends data off the device.

## Supported versions

Only the latest version on `main` (deployed to GitHub Pages) is supported.

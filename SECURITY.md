# Security policy

## Supported versions

Fixes go into the latest release and into `main`. Older releases do not get fixes.

## Report a vulnerability

Do not open a public issue or a pull request for a security problem.

Report it privately with GitHub: open the repository's **Security** tab, choose **Report a vulnerability**, and describe the problem. Only the maintainers can read the report.

Include what you can of:

- what you found, and which part of the project it is in (the studio, the public site or its export, a backend, the asset pipeline, the CI setup);
- the steps to reproduce it, or a proof of concept;
- what an attacker could do with it, and under which role (visitor, viewer, editor, admin or owner);
- the version or commit you tested.

Give the maintainers a reasonable time to fix the problem before you share it. They will tell you when it is fixed.

## What is in scope

- The code in this repository: the studio, the site and its static export, the packages, the Supabase migrations and edge functions, and the asset pipeline.
- A way to run script on a published site, to read or change a site without the role the contract requires, to upload a file that is not checked, or to read form submissions without being an admin or owner.

## What is not

- A site, backend or host that someone else deployed and configured. Report it to them.
- Findings that need a stolen password, a stolen key or a compromised machine.
- The local development setup: its seed users, its test passwords and its `test_reset` function exist only on a developer's machine, and are never meant for a hosted project.
- Denial of service by sending a very large volume of traffic.

## How the project protects itself

[Budgets, accessibility and security](apps/docs/src/content/docs/guides/budgets-accessibility-security.md) describes the controls: the Content Security Policy of an export, validation of every saved document, byte-level checks of uploads, row-level security in the database, rate limits on forms, and the CI scans (CodeQL, gitleaks, `npm audit`).

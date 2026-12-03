# Security policy

## Supported versions

Only the current `main` branch, which is what runs on opencleave.com, receives security fixes.

## Reporting a vulnerability

Please **do not open a public issue**. Report privately through GitHub:

1. Open the **Security** tab of this repository.
2. Choose **Report a vulnerability**.
3. Describe the issue, how to reproduce it, and its impact.

You will get an acknowledgement within 7 days. Once a fix is published, you will be credited unless you would rather not be.

## Scope

OpenCleave is a static site with no server and no accounts. Relevant issues include:

- script injection, for example through stored links, tasks or imported backup files;
- unsafe handling of data from Open-Meteo;
- the service worker serving stale or attacker-controlled content;
- anything that leaks a visitor's saved data off their device.

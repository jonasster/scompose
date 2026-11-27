# Security

## Reporting a problem

Please **do not open a public issue** for a security problem. Report it privately through GitHub instead: on this repository, open the **Security** tab and choose **Report a vulnerability** (or go straight to [the form](https://github.com/jonasster/scomposer/security/advisories/new)).

Please include what you found, how to reproduce it, and which version or commit you tested. You can expect a first answer within a week. Once a fix is released, the advisory is published with credit to you, unless you would rather not be named.

## Supported versions

SCOmposer is young, and only the latest release gets security fixes. Update to it before reporting, if you can (see [the changelog](CHANGELOG.md) and [how to update](docs/SELF-HOSTING.md#update)).

| Version | Security fixes |
| --- | --- |
| Latest 0.x release | Yes |
| Older releases | No |

## What is in scope

- The server and its API: sign-in, sessions, access to courses, media and review links, uploads, and exports.
- The editor, and the learner player inside exported SCORM packages (for example script injection through course content).
- The Docker image and the documented ways of running it.

Out of scope: problems that need an admin account to begin with (admins can already do everything), denial of service through very large uploads on a server you configured without limits, and problems in your LMS, your reverse proxy or other software around SCOmposer.

## How SCOmposer protects itself

For people running it, so you know what to rely on and what to set up yourself:

- There is no public sign-up; admins create accounts. Passwords are hashed with PBKDF2, and sign-in is throttled.
- Writes need a same-origin request (a CSRF check), and session cookies are `HttpOnly` and `SameSite`. Set `COOKIE_SECURE=true` once the site is served over HTTPS.
- The player cleans all rich text with DOMPurify before showing it, so course content cannot run scripts; link buttons accept only `https` and `mailto`. Embeds come from an approved list and run in a sandboxed frame. Translations put text back into the course's own tags and cannot add markup.
- Exported packages make no requests to outside servers.
- HTTPS, backups and keeping the host up to date are up to you: see [docs/SELF-HOSTING.md](docs/SELF-HOSTING.md).

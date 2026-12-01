# Suomi Poikas Website

This is a website for Suomi Poikas, a Finnish-American hockey club located in Vancouver, Washington.

Go to [suomipoikas.com](https://suomipoikas.com) to see the website.

Built by [Jamon Holmgren](https://jamon.dev). A Bun server renders the public pages and runs the Locker Room. The site reads the team results and roster from `src/data/`.

Run `bun install --frozen-lockfile`, `bun test`, and `bunx --package typescript@5.9.3 tsc --noEmit` before pushing. Use `bun start` to preview at http://localhost:5151. Push to `main` to run the checks and deploy through GitHub Actions. If the host rotates its SSH key, verify the new fingerprint through the host console before updating `scripts/verify-deploy-host.sh`.

See [Locker Room operations](src/team/OPERATIONS.md) for private JSON storage, sign-in setup, and backups.

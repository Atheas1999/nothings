# nothings.me

Source code of [nothings.me](https://nothings.me), a quiet place for personal journals:
no likes, no followers, no ads.

This repository is a copy of the code that runs the service, so anyone can check what it
does with their data, for example what the Firebase security rules allow and what the
administration can see. It is published without history and updated from time to time.

## What is where

- `web/` is the site and the journal app as it runs on Netlify
  (`firestore.rules` and `storage.rules` are the database and storage rules;
  the e-mail addresses of administrators are replaced with `example.com`).
- `web/netlify/functions/` are the server functions (link previews, payments webhook,
  reports with Cloudflare Turnstile).
- `stavba/cloudflare/worker.js` serves journals on `name.nothings.me`.
- `stavba/pravidla/` are attack tests of the rules against the Firebase emulator,
  `stavba/testy/` tests of the app in jsdom.
- `stavba/pojistka/` stops billing when the budget is exceeded.

## Czech in the code

The author is Czech. Comments in the Firebase rules are in English; most other
comments are still in Czech and are being translated bit by bit. Names in the code and
database fields stay Czech, because renaming stored fields would break existing journals.
A small glossary:

| Czech | English | Czech | English |
|---|---|---|---|
| denik | journal | spravce | admin |
| zaznam | entry, document | vlastnik | owner |
| prispevek | post | editor (blogu) | blog editor |
| stranka, stranky | page, pages | ucet, ucty | account, accounts |
| koncepty | drafts | pocitadlo | counter |
| kos | trash | pocet | count |
| galerie | gallery (the entries) | ted / dnes / cas | now / today / time |
| fotky, soubory | photos, files | obdobi | period |
| nastaveni | settings | limit, strop | limit, cap |
| registrace | sign-up | predplatne | subscription |
| pozvani | invitations | sdilene | shared (front page, feed) |
| blokovane | blocked | vyhledavace | search engines |
| hlaseni | reports | zmeny | changes ("What changed") |
| odchody | departures (marker after a deleted journal) | stara-jmena | old names (address lock) |
| zamky | app locks (PIN) | jmeno | name |
| smaz, uloz, zaloz | delete, save, create | platny | valid |
| stavba | build | pravidla | rules |
| testy | tests | pojistka | budget safeguard |

## Ideas, bugs and pull requests

Welcome. Open an issue for a bug or an idea, or send a pull request. Changes are not
merged here directly: they are taken over into the working repository, tested and
deployed from there, and appear here with the next update.

By sending a contribution you agree that it is licensed under the same terms as this
repository and that the author may use it in nothings.me, including its paid plans.

## Security

Found a problem? Please write to the address in
[security.txt](https://nothings.me/.well-known/security.txt) before making it public.

## License

Elastic License 2.0, see `LICENSE`. In short: read it, learn from it, change it for
yourself; do not run it as a service for others. It is source-available, not open source
in the OSI sense.

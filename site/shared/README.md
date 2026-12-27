# Shared

- `tokens.css`: colours, type, spacing and radii used by the whole suite. A page overrides only `--field`, `--on-field`, `--accent` and their variants.
- `look.js`: the light and dark toggle used by the hub.

Games are self-contained, so they carry their own copy of the tokens and don't load these files.

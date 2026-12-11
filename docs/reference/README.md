# Reference material — read-only

`LP_Tool_How_It_Works.md` documents an existing internal tool that inspired LP Platform.

Use it for **mechanics**: step order, algorithms, thresholds, Shopify rules and limits.
Do **not** copy its architecture (stdlib HTTP server, JSON files as primary store, in-memory jobs
and OAuth state, data-URI-inlined pages, no app auth, single replica). Each of those is reversed
in this project — see CLAUDE.md §3 and docs/DECISIONS.md D3, D8, D9, D10.

If this document and docs/BUILD_SPEC.md disagree, BUILD_SPEC.md wins.
Never edit this file.

## Studies of other products

- `sidekick-study.md`: Shopify Sidekick and other composers, for Buddy (the page editor's composer).
- `shopify-editor-study.md`: Shopify's theme editor (its section tree, selecting and editing a block), from the owner's recording, for LP's section tree.
- `clearlook-study.md`: Clearlook's analytics dashboard (nav pill, charts and tooltips, card frames, the two globes, number counts, page loads, dot-art empty states that scatter on hover), measured in the owner's account, for Lander. Key frames in `clearlook/`. §12: its website tag (`w.js`), read from the public script and docs (2026-12-11).

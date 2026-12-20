# Review instructions

Failure here means lost notes, or a server that can read them. Both are always Important. The six hard rules in `AGENTS.md` set the bar, so check each one a change touches.

- Nothing sent to the server, logged or put in an error holds plain text, a file name, a path or a key.
- Before a file is overwritten, deleted or merged, its old version must be in the history.
- Think through two devices that edit at once, and a sync that stops half way.
- Code in `plugin/` must start cold on a phone and catch up.
- A change to a message must work with a server or a plugin one version behind, or say that it does not.
- Changes to sync, merge or crypto come with a test that fails without them.
- A change that goes against `docs/decisions.md` needs a new entry there.
- A claim about behaviour needs a file and a line as proof.
- Skip `package-lock.json`, built files and anything CI checks.
- Style and naming are a Nit. Report five of those at most.

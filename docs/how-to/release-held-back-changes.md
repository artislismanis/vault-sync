# Release held-back changes

The plugin holds back large sets of deletes and overwrites. A bad scan of your files can look like that. You check the list, then force the changes through.

## The two limits

The first limit trips on **more than 20 files that are also more than 25%**. It checks each pass of a sync. Each connection (your vault or a shared folder) counts on its own.

| Change                                             | 25% of                          |
| -------------------------------------------------- | ------------------------------- |
| Deletes this device sends to the server            | the files it last synced        |
| Server changes that delete or overwrite files here | the files it has on this device |

**Changes held by the first limit can run without forcing.** A later pass runs them at 20 or fewer. It also runs them at 25% or less of the files above. Adding or pulling files lowers that figure, even within the same sync.

The second limit is on deletes and not overwrites. Once **50 have run in 10 minutes**, the plugin holds the next ones. One pass can take the total past 50.

Your vault and shared folders share this count. Reloading the plugin resets it.

## What you see

- A notice that starts `vault-sync: withholding`.
- A shield icon in the status bar, unless you paused sync or it failed.
- A list of held files, with a heading that starts "Sync paused". Despite this, other changes sync.

To open the list, run the command **Review blocked changes**. On a desktop, you can also right-click the status bar and pick it there.

A big folder move counts as deletes of the old paths. While the plugin holds them, other devices can show the folder twice.

## Check the list first

Make sure you meant each delete and overwrite in it. **Do not force if a folder is missing or half loaded.** Fix the folder, then sync again.

## Force it through

1. Resume sync if you paused it.
2. Open the list.
3. Select **Force sync** for your connection.
4. Select **Force sync** again to confirm.

**This skips both limits for everything held on that connection.** The plugin works out the changes afresh, so what runs can differ from the list. The limits apply again after that one pass.

Each device applies its own limits. Another device can hold the same deletes, so check its list too.

## Stop deletes you did not mean

Deletes marked "(delete burst)" are over the second limit. **A later sync can run them without forcing**, once the 10 minutes clear. Restarting Obsidian clears the count sooner, so act first:

1. Pause sync on the device that shows the list.
2. For **Delete on the server**, put the files back from your trash or a backup.
3. For **Delete locally**, edit the files to keep. The plugin spares edited ones.
4. Resume sync.

These steps also work for deletes held by the first limit. Adding or pulling files can let those run, so pause at once.

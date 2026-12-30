# Clicks and kills that look like a machine

A list of names (ADR 0021) finds a cheat only when somebody knows it. A renamed auto clicker, a macro in the software of a mouse and an aimbot with an unknown name all got past it.

We considered:

- **A hook on the mouse**: every click would wait for our program, and antivirus programs dislike it.
- **Reading Roblox or taking screenshots**: ruled out in ADR 0002 and by the privacy policy.
- **Raw input** (chosen for clicks): Windows hands any program a copy of the clicks. Nothing waits for us, and it says when no device stands behind a click. It is asked for only while the game is in front.
- **What ER:LC reports** (chosen for aim): it never tells a shot from a hit, so only kills and late positions are left. That is weak proof.

Consequences:

- Three runs of 25 clicks within three minutes have to look odd. A click without a device proves nothing alone, because touchpads have none either.
- The limits come from simulated hands, not from real Players. So clicks only open a Report until an owner switches on that they ban. A macro that varies its pauses inside a mouse is still not found.
- Kills never ban, only open Reports. Matches are left out, because they teleport their Players and good ones win every round.
- Windows remembers programs that were opened. That only opens a Report: the program may be gone, or somebody else in the house opened it.
- The folders now include the whole folder of the Windows account and other drives, but never the accounts of other people. Files that are only in the cloud are judged by their name, because opening one would download it.
- An app that is open and stops asking what to look for opens a Report. One that was changed to keep asking and stay silent is not found.
- New names in the list reach a server that saved its own list once (`programsVersion`), so an owner can still delete them.
- `LEGAL_VERSION` went up, so every Player accepts the new policy before anything is looked at again.

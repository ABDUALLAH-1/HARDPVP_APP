# Release tags are one whole number ahead of the version

The version people see started again at 0.1.0 after 0.5.0 had already been published. The app up to 0.5.0 takes an update only when the release's tag is a higher number than its own version, and the tags `v0.1.0` to `v0.5.0` exist.

So the tag is the version with its first number raised by one: 0.1.0 is released as `v1.1.0`. Old apps see a higher number and update. Newer apps read the version from the installer's file name.

Rejected: deleting the old releases to reuse their tags. Every installed app would have had to be reinstalled by hand.

# The overlay is a separate window and never touches Roblox

The overlay is an ordinary transparent always-on-top window. It does not inject into Roblox, hook its rendering or read its memory, because Roblox's anti-cheat can treat that as cheating and get Players banned. All game state therefore comes from the ER:LC API, several seconds old and without height, which is why Proximity Voice uses generous distances and gradual volume changes instead of exact positioning.

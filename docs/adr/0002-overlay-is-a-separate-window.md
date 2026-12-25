# The overlay is a separate window and never touches Roblox

The overlay is an ordinary transparent always-on-top window. It does not inject into Roblox, hook its rendering or read its memory, because Roblox's anti-cheat can treat that as cheating and get Players banned. All game state therefore comes from the ER:LC API, several seconds old and without height, which is why Proximity Voice uses generous distances and gradual volume changes instead of exact positioning.


The game also keeps the focus while a panel is open. A click on a panel does not activate the overlay, and the mouse reaches it only above a panel, so a Player can walk and drive with the menu open. The overlay takes the focus in two cases: while the Player writes in a field, and when they open something in first person, where Roblox pins the mouse to the middle of its window and has to let go of it first.

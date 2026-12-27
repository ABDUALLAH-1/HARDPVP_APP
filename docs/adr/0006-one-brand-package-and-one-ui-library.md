# One brand package and one UI library

The app was built with Mantine and the dashboard with HeroUI, and the logo and colors were copied into the app, the website and the dashboard. A change of look had to be made three times. Now `packages/brand` holds the logo, colors and typeface, and the app uses HeroUI, Tailwind and Lucide like the dashboard. HeroUI won because the dashboard has far more screens than the app.

## Consequences

- The brand package has no build step. Every part reads its source, and the website uses the same values for its plain HTML.
- The bot is installed on its own and still reads `packages/brand`, so a change there makes a new version publish the bot as well.
- The app loads only the HeroUI styles it uses. A new HeroUI component needs its line in `apps/desktop/src/ui/heroui.css`.

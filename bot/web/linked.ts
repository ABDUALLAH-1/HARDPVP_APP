import path from 'node:path';

const at = (file: string) => path.resolve(__dirname, '../..', file);

/**
 * Where the dashboard finds the packages it reads by path. The build and the tests share this list.
 * They need it because the bot is installed alone on GitHub, without the root's node_modules.
 */
export const linked = {
  alias: {
    '@rockhard/shared': at('bot/shared/src/index.ts'),
    '@hardpvp/brand/logo': at('packages/brand/src/logo.tsx'),
    '@hardpvp/brand/theme.css': at('packages/brand/src/theme.css'),
    '@hardpvp/ui/staff': at('packages/ui/src/staff/index.ts'),
    '@hardpvp/ui/shapes.css': at('packages/ui/src/shapes.css'),
    '@hardpvp/ui': at('packages/ui/src/index.ts'),
    '@hardpvp/shared': at('packages/shared/src/index.ts'),
  },
  // The packages of the app lie outside this workspace and must use what is installed for the dashboard.
  dedupe: ['react', 'react-dom', '@heroui/react', 'lucide-react', 'zod'],
};

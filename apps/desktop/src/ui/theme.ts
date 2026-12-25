import { createTheme, type MantineColorsTuple } from '@mantine/core';
import { platform } from '../platform.ts';

const ice: MantineColorsTuple = ['#e9fbfc', '#d3f5f7', '#b6eff2', '#94e9ed', '#5de0e6', '#46c3d6', '#2e9cc6', '#1a77ba', '#0a5bb2', '#004aad'];
const dark: MantineColorsTuple = ['#ffffff', '#d6d6d6', '#a6a6a6', '#8a8a8a', '#3b3b3b', '#2b2b2b', '#141414', '#0a0a0a', '#050505', '#000000'];
const gray: MantineColorsTuple = ['#ffffff', '#e6e6e6', '#c4c4c4', '#a1a1a1', '#7d7d7d', '#5c5c5c', '#404040', '#2a2a2a', '#181818', '#0c0c0c'];

/** Mantine supplies the behaviour of inputs and dialogs. How things look is in styles.css. */
export const theme = createTheme({
  fontFamily: "'Saira Variable', system-ui, sans-serif",
  headings: { fontFamily: "'Saira Variable', system-ui, sans-serif" },
  primaryColor: 'ice',
  primaryShade: 4,
  colors: { ice, dark, gray },
  black: '#000',
  white: '#fff',
  defaultRadius: 2,
  autoContrast: true,
  cursorType: 'pointer',
  components: {
    TextInput: { defaultProps: { size: 'md' } },
    NumberInput: { defaultProps: { size: 'md' } },
    Textarea: { defaultProps: { size: 'md' } },
    Select: { defaultProps: { size: 'md', allowDeselect: false, checkIconPosition: 'right' } },
    Tooltip: { defaultProps: { openDelay: 350, color: 'gray.8', c: 'white' } },
    Modal: { defaultProps: { centered: true, overlayProps: { backgroundOpacity: 0.7 }, withOverlay: platform.surface === 'launcher', transitionProps: { duration: 120 } } },
  },
});

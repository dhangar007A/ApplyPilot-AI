import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: 'ApplyPilot — AI Job Autofill',
    short_name: 'ApplyPilot',
    description:
      'Local-first AI job application autofill. Fills forms in one click and drafts tailored, fact-only answers with your Gemini or OpenAI key.',
    version: '1.1.0',
    permissions: ['activeTab', 'storage', 'sidePanel', 'scripting'],
    host_permissions: [
      'https://generativelanguage.googleapis.com/*',
      'https://api.openai.com/*',
    ],
    commands: {
      'autofill-active-tab': {
        suggested_key: {
          default: 'Alt+Shift+F',
        },
        description: 'Open ApplyPilot and autofill the current job application form',
      },
    },
    icons: {
      16: 'icon/16.png',
      32: 'icon/32.png',
      48: 'icon/48.png',
      128: 'icon/128.png',
    },
    action: {
      default_title: 'Open ApplyPilot Side Panel',
      default_icon: {
        16: 'icon/16.png',
        32: 'icon/32.png',
        48: 'icon/48.png',
      },
    },
    side_panel: {
      default_path: 'sidepanel.html',
    },
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'self';",
    },
  },
});

import { defineContentScript } from 'wxt/utils/define-content-script';
import { mountPageAgent } from '@/lib/page-agent';

export default defineContentScript({
  matches: [
    '*://*.greenhouse.io/*',
    '*://*.lever.co/*',
    '*://*.ashbyhq.com/*',
    '*://*.myworkdayjobs.com/*',
    '*://*.smartrecruiters.com/*',
    '*://*.workable.com/*',
    '*://*.bamboohr.com/*',
    '*://*.icims.com/*',
    '*://*.jobvite.com/*',
  ],
  runAt: 'document_idle',
  main() {
    mountPageAgent();
  },
});

import { mountPageAgent } from '@/lib/page-agent';

// Mount the exact same ApplyPilot content agent used on real ATS pages
mountPageAgent();

const form = document.getElementById('application_form');
const toast = document.getElementById('demo-toast');

form?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (toast) toast.style.display = 'block';
});

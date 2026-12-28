export type ControlKind =
  | 'input'
  | 'textarea'
  | 'select'
  | 'radio_group'
  | 'combobox';

export interface ScannedField {
  fieldId: string;
  element: HTMLElement;
  radioElements?: HTMLInputElement[];
  kind: ControlKind;
  inputType: string;
  name: string;
  id: string;
  dataAutomationId: string;
  dataQa: string;
  label: string;
  placeholder: string;
  helperText: string;
  currentValue: string;
  required: boolean;
  maxLength?: number;
  inferredMaxWords?: number;
}

const IGNORED_INPUT_TYPES = new Set([
  'hidden',
  'submit',
  'button',
  'reset',
  'image',
  'file',
  'password',
  'color',
  'range',
]);

function isVisible(el: HTMLElement): boolean {
  if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
  const win = el.ownerDocument?.defaultView || window;
  const style = win.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function cleanLabel(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/\s+/g, ' ')
    .replace(/\s*\*+\s*$/, '')
    .replace(/\(required\)/i, '')
    .trim()
    .slice(0, 260);
}

function extractTextFromIds(doc: Document, ids: string): string {
  return ids
    .split(/\s+/)
    .map((id) => doc.getElementById(id)?.textContent ?? '')
    .join(' ')
    .trim();
}

function findNearestPrecedingLabel(el: HTMLElement): string {
  // Check previous sibling inside the same wrapper container
  let prev = el.previousElementSibling;
  let hops = 0;
  while (prev && hops < 3) {
    if (/^(LABEL|SPAN|DIV|P|H2|H3|H4|H5|LEGEND)$/.test(prev.tagName)) {
      const txt = cleanLabel(prev.textContent);
      if (txt.length >= 2 && txt.length <= 200) return txt;
    }
    prev = prev.previousElementSibling;
    hops++;
  }

  // Climb up to 3 parent levels to find an associated question label
  let parent: HTMLElement | null = el.parentElement;
  for (let depth = 0; depth < 3 && parent; depth++) {
    const labelEl = parent.querySelector(
      ':scope > label, :scope > legend, :scope > .text, :scope > .application-label, :scope > [class*="label" i], :scope > h3, :scope > h4',
    );
    if (labelEl && !labelEl.contains(el)) {
      const txt = cleanLabel(labelEl.textContent);
      if (txt.length >= 2 && txt.length <= 240) return txt;
    }
    if (labelEl && labelEl.contains(el)) {
      const clone = labelEl.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('input, textarea, select, button').forEach((n) => n.remove());
      const txt = cleanLabel(clone.textContent);
      if (txt.length >= 2 && txt.length <= 240) return txt;
    }
    const prevParentSibling = parent.previousElementSibling;
    if (prevParentSibling && /^(LABEL|DIV|P|H2|H3|H4|LEGEND)$/.test(prevParentSibling.tagName)) {
      const txt = cleanLabel(prevParentSibling.textContent);
      if (txt.length >= 2 && txt.length <= 200 && !prevParentSibling.querySelector('input,textarea,select')) {
        return txt;
      }
    }
    parent = parent.parentElement;
  }

  return '';
}

function extractHelperText(el: HTMLElement): string {
  const doc = el.ownerDocument || document;
  const describedBy = el.getAttribute('aria-describedby');
  if (describedBy) {
    const txt = cleanLabel(extractTextFromIds(doc, describedBy));
    if (txt) return txt;
  }
  const next = el.nextElementSibling;
  if (next && /^(SMALL|SPAN|P|DIV)$/.test(next.tagName)) {
    const txt = cleanLabel(next.textContent);
    if (txt.length >= 4 && txt.length <= 180) return txt;
  }
  return '';
}

export function inferMaxWordsFromText(text: string): number | undefined {
  const wordMatch = text.match(/\b(?:max(?:imum)?|under|less than|up to|no more than|limit(?:\s+of)?)\s*(\d{2,4})\s*words?\b/i) ||
    text.match(/\b(\d{2,4})\s*words?\s*(?:max|or fewer|or less|limit)\b/i);
  if (wordMatch?.[1]) {
    const n = Number(wordMatch[1]);
    if (n >= 15 && n <= 1500) return n;
  }
  const sentenceMatch = text.match(/\b(\d)\s*[-–]?\s*(\d)?\s*sentences?\b/i);
  if (sentenceMatch?.[1]) {
    const hi = Number(sentenceMatch[2] || sentenceMatch[1]);
    if (hi >= 1 && hi <= 10) return hi * 22;
  }
  return undefined;
}

export function extractFieldLabel(el: HTMLElement): string {
  const doc = el.ownerDocument || document;

  // 1. Explicit <label for="id">
  if (el.id) {
    const explicit = doc.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (explicit) {
      const txt = cleanLabel(explicit.textContent);
      if (txt) return txt;
    }
  }

  // 2. aria-labelledby
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const txt = cleanLabel(extractTextFromIds(doc, labelledBy));
    if (txt) return txt;
  }

  // 3. aria-label
  const ariaLabel = cleanLabel(el.getAttribute('aria-label'));
  if (ariaLabel) return ariaLabel;

  // 4. Wrapping <label>
  const wrapping = el.closest('label');
  if (wrapping) {
    const clone = wrapping.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('input, textarea, select, button, small').forEach((n) => n.remove());
    const txt = cleanLabel(clone.textContent);
    if (txt) return txt;
  }

  // 5. Nearest preceding label / heading / text node
  const nearest = findNearestPrecedingLabel(el);
  if (nearest) return nearest;

  // 6. Placeholder fallback
  const placeholder = cleanLabel(el.getAttribute('placeholder'));
  if (placeholder) return placeholder;

  // 7. name/id fallback
  const rawName = el.getAttribute('name') || el.id || '';
  return cleanLabel(rawName.replace(/[_-]+/g, ' '));
}

function collectRoots(root: Document | ShadowRoot): Array<Document | ShadowRoot> {
  const roots: Array<Document | ShadowRoot> = [root];
  const queue: Array<Document | ShadowRoot> = [root];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const allEls = current.querySelectorAll('*');
    for (const el of allEls) {
      // Traverse open Shadow DOMs (skip ApplyPilot's own UI hosts)
      if (el.shadowRoot && !el.hasAttribute('data-applypilot-host')) {
        roots.push(el.shadowRoot);
        queue.push(el.shadowRoot);
      }
      // Traverse accessible same-origin iframes
      if (el.tagName === 'IFRAME') {
        try {
          const iframeDoc = (el as HTMLIFrameElement).contentDocument;
          if (iframeDoc && iframeDoc.body) {
            roots.push(iframeDoc);
            queue.push(iframeDoc);
          }
        } catch {
          // Cross-origin iframe — safely ignore
        }
      }
    }
  }
  return roots;
}

let globalFieldSeq = 1;

function nextUniqueFieldId(roots: Array<Document | ShadowRoot>): string {
  // Ensure globalFieldSeq stays strictly above any existing data-applypilot-id in the DOM
  for (const root of roots) {
    root.querySelectorAll('[data-applypilot-id]').forEach((node) => {
      const val = node.getAttribute('data-applypilot-id') || '';
      const m = val.match(/^ap_field_(\d+)$/);
      if (m?.[1]) {
        const n = Number(m[1]);
        if (n >= globalFieldSeq) globalFieldSeq = n + 1;
      }
    });
  }
  return `ap_field_${globalFieldSeq++}`;
}

export function scanFormFields(rootDoc: Document = document): ScannedField[] {
  const roots = collectRoots(rootDoc);
  const fields: ScannedField[] = [];
  const seenElements = new WeakSet<HTMLElement>();
  const radioGroups = new Map<string, HTMLInputElement[]>();
  const seenIds = new Set<string>();

  for (const root of roots) {
    const candidates = root.querySelectorAll<HTMLElement>(
      'input, textarea, select, [role="combobox"], [role="listbox"]',
    );

    for (const el of candidates) {
      if (seenElements.has(el)) continue;
      if (el.closest('[data-applypilot-host]')) continue;
      if ((el as HTMLInputElement).disabled || (el as HTMLInputElement).readOnly) continue;

      const tag = el.tagName.toLowerCase();
      if (tag === 'input') {
        const input = el as HTMLInputElement;
        const type = (input.type || 'text').toLowerCase();
        if (IGNORED_INPUT_TYPES.has(type)) continue;
        // Skip CAPTCHA / honeypot fields
        const ident = `${input.name} ${input.id} ${input.className}`.toLowerCase();
        if (/captcha|recaptcha|hcaptcha|turnstile|honeypot|bot[-_]?check/.test(ident)) continue;

        if (type === 'radio') {
          if (!isVisible(input)) continue;
          const groupKey = `${input.name || input.id || 'radio'}`;
          const list = radioGroups.get(groupKey) ?? [];
          list.push(input);
          radioGroups.set(groupKey, list);
          seenElements.add(input);
          continue;
        }
        if (type === 'checkbox') {
          // Leave checkboxes alone (usually EEO/consent/terms agreements)
          continue;
        }
      }

      if (!isVisible(el)) continue;
      seenElements.add(el);

      let fieldId = el.getAttribute('data-applypilot-id') || '';
      if (!fieldId || seenIds.has(fieldId)) {
        fieldId = nextUniqueFieldId(roots);
        el.setAttribute('data-applypilot-id', fieldId);
      }
      seenIds.add(fieldId);

      const role = el.getAttribute('role')?.toLowerCase();
      const kind: ControlKind =
        tag === 'textarea'
          ? 'textarea'
          : tag === 'select'
            ? 'select'
            : role === 'combobox' || role === 'listbox'
              ? 'combobox'
              : 'input';

      const inputType = tag === 'input' ? ((el as HTMLInputElement).type || 'text').toLowerCase() : kind;
      const label = extractFieldLabel(el);
      const placeholder = cleanLabel(el.getAttribute('placeholder'));
      const helperText = extractHelperText(el);
      const maxLenAttr = el.getAttribute('maxlength');
      const maxLength = maxLenAttr && Number(maxLenAttr) > 0 ? Number(maxLenAttr) : undefined;
      const inferredMaxWords = inferMaxWordsFromText(`${label} ${placeholder} ${helperText}`);
      const currentValue =
        tag === 'input' || tag === 'textarea' || tag === 'select'
          ? (el as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value ?? ''
          : el.textContent?.trim() ?? '';

      fields.push({
        fieldId,
        element: el,
        kind,
        inputType,
        name: el.getAttribute('name') || '',
        id: el.id || '',
        dataAutomationId: el.getAttribute('data-automation-id') || '',
        dataQa: el.getAttribute('data-qa') || '',
        label,
        placeholder,
        helperText,
        currentValue,
        required: el.hasAttribute('required') || el.getAttribute('aria-required') === 'true',
        maxLength,
        inferredMaxWords,
      });
    }
  }

  // Add grouped radio inputs (e.g., Yes/No sponsorship/relocation)
  for (const [groupKey, radios] of radioGroups.entries()) {
    const first = radios[0];
    if (!first) continue;
    const fieldset = first.closest('fieldset');
    const legendTxt = cleanLabel(fieldset?.querySelector('legend')?.textContent);
    const groupLabel = legendTxt || findNearestPrecedingLabel(first) || groupKey;
    let fieldId = first.getAttribute('data-applypilot-id') || '';
    if (!fieldId || seenIds.has(fieldId)) {
      fieldId = nextUniqueFieldId(roots);
      first.setAttribute('data-applypilot-id', fieldId);
    }
    seenIds.add(fieldId);
    const checked = radios.find((r) => r.checked);
    fields.push({
      fieldId,
      element: first,
      radioElements: radios,
      kind: 'radio_group',
      inputType: 'radio',
      name: groupKey,
      id: first.id || '',
      dataAutomationId: first.getAttribute('data-automation-id') || '',
      dataQa: first.getAttribute('data-qa') || '',
      label: groupLabel,
      placeholder: '',
      helperText: '',
      currentValue: checked ? checked.value : '',
      required: radios.some((r) => r.required),
    });
  }

  return fields;
}

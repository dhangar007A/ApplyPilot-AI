/**
 * React / Angular / Vue-safe DOM value setters.
 * Plain `el.value = ...` bypasses React's internal value tracker and is ignored on submit.
 */

function resetReactValueTracker(el: HTMLElement, previousValue: string): void {
  const tracker = (el as unknown as { _valueTracker?: { setValue: (v: string) => void } })._valueTracker;
  if (tracker && typeof tracker.setValue === 'function') {
    tracker.setValue(previousValue);
  }
}

function dispatchFieldEvents(el: HTMLElement): void {
  const win = el.ownerDocument?.defaultView || window;
  el.dispatchEvent(new win.Event('input', { bubbles: true, composed: true }));
  el.dispatchEvent(new win.Event('change', { bubbles: true, composed: true }));
  el.dispatchEvent(new win.FocusEvent('blur', { bubbles: true, composed: true }));
}

export function setInputValue(el: HTMLInputElement, value: string): boolean {
  const win = el.ownerDocument?.defaultView || window;
  const nativeSetter = Object.getOwnPropertyDescriptor(
    win.HTMLInputElement.prototype,
    'value',
  )?.set;

  const prev = el.value;
  el.focus?.();
  if (nativeSetter) {
    nativeSetter.call(el, value);
  } else {
    el.value = value;
  }
  resetReactValueTracker(el, prev);
  dispatchFieldEvents(el);
  return true;
}

export function setTextAreaValue(el: HTMLTextAreaElement, value: string): boolean {
  const win = el.ownerDocument?.defaultView || window;
  const nativeSetter = Object.getOwnPropertyDescriptor(
    win.HTMLTextAreaElement.prototype,
    'value',
  )?.set;

  const prev = el.value;
  el.focus?.();
  if (nativeSetter) {
    nativeSetter.call(el, value);
  } else {
    el.value = value;
  }
  resetReactValueTracker(el, prev);
  dispatchFieldEvents(el);
  return true;
}

function normalizeOption(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function setSelectValue(el: HTMLSelectElement, desiredValue: string): { ok: boolean; matchedLabel?: string } {
  const target = normalizeOption(desiredValue);
  if (!target) return { ok: false };

  const options = Array.from(el.options).filter((opt) => !opt.disabled);
  // Skip blank/placeholder first options during fuzzy matching
  const substantive = options.filter(
    (opt) => opt.value.trim() !== '' && !/^(select|choose|--|please select)/i.test(opt.text.trim()),
  );

  // 1. Exact value or text match
  let match =
    substantive.find((o) => normalizeOption(o.value) === target) ||
    substantive.find((o) => normalizeOption(o.text) === target);

  // 2. Yes/No smart boolean match
  if (!match && (target === 'yes' || target === 'no')) {
    match = substantive.find((o) => {
      const t = normalizeOption(o.text);
      return t === target || t.startsWith(`${target} `);
    });
  }

  // 3. Contains / reverse contains match
  if (!match) {
    match = substantive.find((o) => {
      const t = normalizeOption(o.text);
      const v = normalizeOption(o.value);
      return (t.length >= 2 && (t.includes(target) || target.includes(t))) ||
        (v.length >= 2 && (v.includes(target) || target.includes(v)));
    });
  }

  if (!match) return { ok: false };

  const win = el.ownerDocument?.defaultView || window;
  const nativeSetter = Object.getOwnPropertyDescriptor(
    win.HTMLSelectElement.prototype,
    'value',
  )?.set;

  const prev = el.value;
  el.focus?.();
  if (nativeSetter) {
    nativeSetter.call(el, match.value);
  } else {
    el.value = match.value;
  }
  resetReactValueTracker(el, prev);
  dispatchFieldEvents(el);
  return { ok: true, matchedLabel: match.text.trim() };
}

export function setCheckboxOrRadio(el: HTMLInputElement, checked: boolean): boolean {
  const win = el.ownerDocument?.defaultView || window;
  if (el.checked === checked) return true;
  el.focus?.();
  // Prefer native .click() for React 18/19 controlled radio/checkbox compatibility
  if (el.type === 'radio' && checked) {
    el.click();
    if (!el.checked) {
      const nativeSetter = Object.getOwnPropertyDescriptor(
        win.HTMLInputElement.prototype,
        'checked',
      )?.set;
      if (nativeSetter) nativeSetter.call(el, true);
      else el.checked = true;
      el.dispatchEvent(new win.Event('change', { bubbles: true, composed: true }));
    }
    return true;
  }
  const nativeSetter = Object.getOwnPropertyDescriptor(
    win.HTMLInputElement.prototype,
    'checked',
  )?.set;
  if (nativeSetter) {
    nativeSetter.call(el, checked);
  } else {
    el.checked = checked;
  }
  el.dispatchEvent(new win.Event('click', { bubbles: true, composed: true }));
  el.dispatchEvent(new win.Event('input', { bubbles: true, composed: true }));
  el.dispatchEvent(new win.Event('change', { bubbles: true, composed: true }));
  return true;
}

export function coerceNumericValue(raw: string): string {
  const match = raw.replace(/,/g, '').match(/\d+(?:\.\d+)?/);
  return match?.[0] ?? '';
}

export function setComboboxValue(el: HTMLElement, desiredValue: string): { ok: boolean; matchedLabel?: string } {
  const doc = el.ownerDocument || document;
  const target = normalizeOption(desiredValue);
  if (!target) return { ok: false };

  // If combobox is an <input>, set text and attempt to click matching listbox option
  if (el.tagName.toLowerCase() === 'input') {
    setInputValue(el as HTMLInputElement, desiredValue);
  }

  const listboxId = el.getAttribute('aria-controls') || el.getAttribute('aria-owns');
  const listbox = listboxId ? doc.getElementById(listboxId) : null;
  const optionRoot = listbox || doc;
  const options = Array.from(optionRoot.querySelectorAll<HTMLElement>('[role="option"]'));
  if (options.length === 0) {
    return el.tagName.toLowerCase() === 'input'
      ? { ok: true, matchedLabel: desiredValue }
      : { ok: false };
  }

  const match =
    options.find((o) => normalizeOption(o.textContent || '') === target) ||
    options.find((o) => {
      const txt = normalizeOption(o.textContent || '');
      return txt.length >= 2 && (txt.includes(target) || target.includes(txt));
    });

  if (!match) {
    return el.tagName.toLowerCase() === 'input'
      ? { ok: true, matchedLabel: desiredValue }
      : { ok: false };
  }

  match.click();
  return { ok: true, matchedLabel: (match.textContent || desiredValue).trim() };
}

export function getSnapshotValue(el: HTMLElement, radioElements?: HTMLInputElement[]): string {
  if (radioElements && radioElements.length > 0) {
    return radioElements.find((r) => r.checked)?.value ?? '';
  }
  const tag = el.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    return (el as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value ?? '';
  }
  return el.textContent ?? '';
}

export function setElementValue(el: HTMLElement, value: string): { ok: boolean; matchedLabel?: string } {
  const tag = el.tagName.toLowerCase();
  if (tag === 'textarea') {
    setTextAreaValue(el as HTMLTextAreaElement, value);
    return { ok: true, matchedLabel: value };
  }
  if (tag === 'select') {
    return setSelectValue(el as HTMLSelectElement, value);
  }
  if (tag === 'input') {
    const input = el as HTMLInputElement;
    const type = (input.type || 'text').toLowerCase();
    if (type === 'radio' || type === 'checkbox') {
      const normalized = value.toLowerCase().trim();
      setCheckboxOrRadio(input, normalized === 'yes' || normalized === 'true' || normalized === '1');
      return { ok: true, matchedLabel: value };
    }
    if (type === 'number') {
      const numeric = coerceNumericValue(value);
      if (!numeric) return { ok: false };
      setInputValue(input, numeric);
      return { ok: true, matchedLabel: numeric };
    }
    setInputValue(input, value);
    return { ok: true, matchedLabel: value };
  }
  return { ok: false };
}

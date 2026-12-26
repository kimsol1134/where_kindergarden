/** A single domestic school number. Do not concatenate extensions, ranges or partial numbers. */
export function schoolDial(value: string | null | undefined): string | undefined {
  const input = value?.trim().replace(/^\(?(0[0-9]{1,2})\) ?/, '$1-');
  const single = /^(?:(?:02|03[1-3]|04[1-4]|05[1-5]|06[1-4])[- ]?[0-9]{3,4}[- ]?[0-9]{4}|0[17]0[- ]?[0-9]{4}[- ]?[0-9]{4})$/;
  if (input && single.test(input)) return input.replace(/[ -]/g, '');
}

export function schoolHomepage(value: string | null | undefined): string | undefined {
  const input = value?.trim();
  if (!input || /[\s\\]/.test(input) || input.startsWith('/') ||
      (/^[a-z][\w+.-]*:/i.test(input) && !/^https?:\/\//i.test(input))) return;
  try {
    const url = new URL(/^https?:\/\//i.test(input) ? input : 'https://' + input);
    if (url.username || url.password || !url.hostname.includes('.') ||
        url.hostname.split('.').some(label => !label) || /^\d+(\.\d+)*$/.test(url.hostname)) return;
    return url.href;
  } catch {
    return;
  }
}

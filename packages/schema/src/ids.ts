const ALPHA = 'abcdefghijklmnopqrstuvwxyz';
const ALNUM = 'abcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Short random id. Always starts with a letter so it is valid as an XML ID
 * (SCORM manifest identifiers) and as a SCORM 2004 interaction id.
 */
export function newId(length = 10): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = ALPHA[bytes[0] % ALPHA.length];
  for (let i = 1; i < length; i++) out += ALNUM[bytes[i] % ALNUM.length];
  return out;
}

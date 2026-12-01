/**
 * Ports and directories of one end-to-end run. The defaults are unchanged; a run on other ports
 * (E2E_API_PORT, E2E_WEB_PORT) also gets a database, mailbox and build of its own, so two suites
 * can run side by side in one checkout without deleting each other's data or bundle.
 */
/** A port as written: digits only, 1 to 65535. The value ends up in paths that are deleted (rm -rf), so nothing else passes. */
export function port(name: string, raw: string | undefined, fallback: string): string {
  const v = raw ?? fallback
  if (!/^[0-9]{1,5}$/.test(v) || Number(v) < 1 || Number(v) > 65535) throw new Error(`${name} must be a port number from 1 to 65535, got ${JSON.stringify(v)}`)
  return String(Number(v))
}
export const API_PORT = port('E2E_API_PORT', process.env.E2E_API_PORT, '8787')
export const WEB_PORT = port('E2E_WEB_PORT', process.env.E2E_WEB_PORT, '4173')
/** the API's DATA_DIR: SQLite database and mails.log (the mailbox the tests read) */
export const DATA_DIR = API_PORT === '8787' ? '.e2e-data' : `.e2e-data-${API_PORT}`
/** where the app is built and previewed from */
export const OUT_DIR = WEB_PORT === '4173' ? 'dist' : `dist-e2e-${WEB_PORT}`

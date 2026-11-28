/** Three blocks stacked: the SCOmposer mark. Used by the app bar and the landing page. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect x="2" y="20" width="28" height="10" rx="3" fill="#2b4bff" stroke="#14121f" strokeWidth="2" />
      <rect x="9" y="11" width="19" height="10" rx="3" fill="#ffc93c" stroke="#14121f" strokeWidth="2" />
      <rect className="k-logo-top" x="4" y="2" width="13" height="10" rx="3" fill="#ff5a36" stroke="#14121f" strokeWidth="2" />
    </svg>
  );
}

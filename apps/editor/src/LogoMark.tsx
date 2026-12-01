/** The mark's own proportions (its viewBox is 654 × 348). */
const MARK_RATIO = 654 / 348;

/**
 * The Scompose mark: the course workshop from toodls.dev (public/mark.svg, also the favicon).
 * `size` is its height; the width follows. Used by the app bar, the editor's back button, the sign-in page
 * and the landing page, always next to the name or a label, so it is decorative.
 */
export function LogoMark({ size = 32 }: { size?: number }) {
  return <img className="logo-mark" src="/mark.svg" alt="" width={Math.round(size * MARK_RATIO)} height={size} draggable={false} />;
}

import { LogoMark } from '../LogoMark';
import { PRODUCT } from './copy';

export { LogoMark };

export function Logo({ href = '#main', onClick }: { href?: string; onClick?: () => void }) {
  return (
    <a href={href} className="k-logo" translate="no" onClick={onClick}>
      <LogoMark />
      <span className="k-logo-word">{PRODUCT}</span>
    </a>
  );
}

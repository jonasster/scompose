import { useEffect, useState } from 'react';
import { DEFAULT_BRAND, type OrgBrand } from '@scomposer/schema';
import { api } from './api';

/** The server's brand (its BRAND_FILE), fetched once and shared by every component that asks. */
let current: OrgBrand | null = null;
let loading: Promise<OrgBrand> | null = null;

function loadBrand(): Promise<OrgBrand> {
  loading ??= api
    .site()
    .then((s) => (current = s.brand ?? DEFAULT_BRAND))
    .catch(() => {
      loading = null; // try again next time
      return DEFAULT_BRAND;
    });
  return loading;
}

/** The organisation's brand colours. Shows the neutral default until the server has answered. */
export function useBrand(): OrgBrand {
  const [brand, setBrand] = useState<OrgBrand>(current ?? DEFAULT_BRAND);
  useEffect(() => {
    let live = true;
    void loadBrand().then((b) => live && setBrand(b));
    return () => {
      live = false;
    };
  }, []);
  return brand;
}

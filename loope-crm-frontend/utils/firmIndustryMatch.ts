const norm = (val: unknown) => String(val || '').trim().toLowerCase();

const phoneDigits = (val: unknown) => {
  let d = String(val || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (/^05\d{8}$/.test(d)) d = `971${d.slice(1)}`;
  return d;
};

export function findMatchingFirmIndustry(
  query: string,
  customers: any[] = [],
  leads: any[] = [],
  phoneInput = ''
): { industry: string; sourceLabel: string } | null {
  const candidates = [...customers, ...leads].filter(item => item && String(item.industry || '').trim());
  if (!candidates.length) return null;

  const qNorm = norm(query);
  const qPhone = phoneDigits(phoneInput);

  if (qPhone.length >= 7) {
    const byPhone = candidates.find(item => phoneDigits(item.phone) === qPhone);
    if (byPhone) {
      return { industry: String(byPhone.industry).trim(), sourceLabel: byPhone.company || byPhone.name };
    }
  }

  if (qNorm) {
    const exact = candidates.find(item => norm(item.company) === qNorm || norm(item.name) === qNorm);
    if (exact) {
      return { industry: String(exact.industry).trim(), sourceLabel: exact.company || exact.name };
    }
  }

  if (qNorm.length >= 4) {
    const partial = candidates.filter(item => norm(item.company).includes(qNorm) || norm(item.name).includes(qNorm));
    const distinctIndustries = new Set(partial.map(item => norm(item.industry)));
    if (partial.length > 0 && distinctIndustries.size === 1) {
      return { industry: String(partial[0].industry).trim(), sourceLabel: partial[0].company || partial[0].name };
    }
  }

  return null;
}

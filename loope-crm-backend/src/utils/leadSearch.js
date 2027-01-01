// Builds the "any of these match" conditions for the leads search box.
const TEXT_FIELDS = ['firstName', 'lastName', 'email', 'phone', 'company', 'subject'];

// Phones are stored as +971…; staff type 05…, 971…, 00971… or add spaces and dashes.
function phoneDigits(term) {
  if (!/^[+\d\s().-]+$/.test(term)) return null;
  let digits = term.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = digits.slice(1);
  return digits.length >= 3 ? digits : null;
}

function leadSearchConditions(search) {
  const term = String(search ?? '').trim();
  if (!term) return null;
  const conditions = TEXT_FIELDS.map(field => ({ [field]: { contains: term } }));
  const digits = phoneDigits(term);
  if (digits) conditions.push({ phone: { contains: digits } });
  // "First Last" is stored in two columns: every word must appear in the name or company.
  const words = term.split(/\s+/).slice(0, 6);
  if (!digits && words.length > 1) {
    conditions.push({ AND: words.map(word => ({ OR: ['firstName', 'lastName', 'company'].map(field => ({ [field]: { contains: word } })) })) });
  }
  return conditions;
}

module.exports = { leadSearchConditions, phoneDigits };

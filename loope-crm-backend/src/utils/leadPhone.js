const invalid = () => { throw { statusCode: 400, message: 'Enter a valid UAE mobile number or an international phone number with its country code' }; };

function normalizeLeadPhone(value) {
  if (typeof value !== 'string') invalid();
  const input = value.trim();
  if (!input || input.length > 20 || !/^[+\d\s().-]+$/.test(input) || /\+/.test(input.slice(1))) invalid();
  let digits = input.replace(/\D/g, '');
  if (/^05\d{8}$/.test(digits)) digits = `971${digits.slice(1)}`;
  else if (/^5\d{8}$/.test(digits)) digits = `971${digits}`;
  else if (digits.startsWith('00')) digits = digits.slice(2);
  else if (!input.startsWith('+') && !/^9715\d{8}$/.test(digits)) invalid();
  if (!/^[1-9]\d{6,14}$/.test(digits)) invalid();
  return `+${digits}`;
}

module.exports = { normalizeLeadPhone };

export const formatDateDDMMYYYY = (value, fallback = '-') => {
  if (value == null || value === '') return fallback;

  if (Array.isArray(value)) {
    if (value.length < 3) return fallback;
    const [year, month, day] = value;
    if (!year || !month || !day) return fallback;
    return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
  }

  let text = String(value).trim();
  if (!text) return fallback;

  if (/^\d{2}\/\d{2}\/\d{4}$/.test(text)) return text;

  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    return `${day}/${month}/${year}`;
  }

  return text;
};

export const toISODate = value => {
  if (value == null || value === '') return '';

  if (Array.isArray(value)) {
    if (value.length < 3) return '';
    const [year, month, day] = value;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  let text = String(value).trim();
  const dmyMatch = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dmyMatch) {
    const [, day, month, year] = dmyMatch;
    return `${year}-${month}-${day}`;
  }

  const isoMatch = text.match(/^(\d{4})-\d{2}-\d{2}/);
  return isoMatch ? text.slice(0, 10) : '';
};

export const todayISO = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

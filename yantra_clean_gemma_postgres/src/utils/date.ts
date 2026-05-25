export const formatDateTime = (dateString: string) => {
  if (!dateString) return '';

  // Parse the GMT date string explicitly
  const date = new Date(dateString + 'Z'); // 'Z' means UTC/GMT

  const formatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', // convert to IST
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  return formatter.format(date).replace(/\//g, '-');
};

export const formatDate = (dateString: string) => {
  if (!dateString) return '';

  const date = new Date(dateString + 'Z'); // treat as GMT

  const formatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return formatter.format(date).replace(/\//g, '-');
};
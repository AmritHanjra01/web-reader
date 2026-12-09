export const isUrlAbsolute = (url: string) => {
  if (typeof url !== 'string') return false;
  return url.indexOf('://') > 0 || url.indexOf('//') === 0;
};

const config = [
  { ignores: ['dist/**'] },
  ...(await import('@orbit/config-eslint/base')).default,
];

export default config;

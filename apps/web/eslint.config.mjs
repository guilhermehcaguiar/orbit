import next from '@orbit/config-eslint/next';

const config = [
  // Relatórios gerados pelo Playwright não são código do projeto.
  { ignores: ['playwright-report/**', 'test-results/**'] },
  ...next,
];

export default config;

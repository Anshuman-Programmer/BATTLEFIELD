export default {
  build: { target: 'esnext', rolldownOptions: { input: ['index.html', 'about.html'] } },
  worker: { format: 'es' },
}

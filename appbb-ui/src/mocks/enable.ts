export async function enableMocks() {
  if (!import.meta.env.DEV || import.meta.env.VITE_ENABLE_MSW === 'false') return

  const { worker } = await import('@/mocks/browser')
  await worker.start({
    serviceWorker: { url: '/mockServiceWorker.js' },
  })
}
